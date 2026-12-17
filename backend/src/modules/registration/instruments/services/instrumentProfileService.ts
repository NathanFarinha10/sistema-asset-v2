import { planRecordFact } from '@shared/database/bitemporal';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import {
  countOutside,
  documentStandings,
  isCurrentStanding,
  type DocumentStanding,
} from '@shared/domain/fundDocuments';
import { instrumentDocumentGroup } from '@shared/domain/subjectDocuments';
import { AppError } from '@shared/errors';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as repository from '../repositories/instrumentProfileRepository';
import type { InstrumentDocumentType } from '../types/instrument.types';
import {
  applyProfilePatch,
  checkProfileConsistency,
  checkProfilePatch,
  hasProfile,
  profileGroups,
} from '../utils/profileFields';
import {
  firstVersion,
  fromCreditFact,
  fromFundHeader,
  fromPositionLine,
  type SuggestionSource,
} from '../utils/profileSuggestions';

/**
 * A ficha por tipo e os documentos do instrumento (pedido do usuário de 16/11/2026). A ficha
 * edita só o que mudou, a partir de uma data (em branco, agora), com fonte e autor por campo; a
 * versão anterior fica no histórico. O documento fica pelo hash e se retira, nunca se apaga.
 */

export const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];
export const ALLOWED_FILE_EXTENSIONS = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
];
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const notFound = () =>
  new AppError('Instrumento não encontrado.', 404, { code: 'INSTRUMENT_NOT_FOUND' });

function profileAt(rows: Awaited<ReturnType<typeof repository.knownProfiles>>, at: Date) {
  return rows.find(
    (row) =>
      row.validFrom.getTime() <= at.getTime() &&
      (row.validTo === null || row.validTo.getTime() > at.getTime()),
  );
}

/**
 * As fontes que podem pré-preencher a ficha, na ordem de precedência: no crédito, a servicer
 * (fonte do contrato) antes do XML; depois o XML do administrador; por fim o header do fundo
 * investido, quando a cota é de um fundo da casa.
 */
async function suggestionSources(instrumentId: string, category: string) {
  const sources: SuggestionSource[] = [];
  if (category === 'cci') {
    const fact = await repository.latestCreditFact(instrumentId);
    if (fact) {
      sources.push({ source: fact.source, refDate: fact.dataBase, values: fromCreditFact(fact) });
    }
  }
  const line = await repository.latestXmlLine(instrumentId);
  if (line) {
    const values = fromPositionLine(line);
    sources.push({ source: 'xml_anbima', refDate: line.positionDate, values });
    const fundCnpj = line.block === 'cotas' ? values.cnpj_fundo : undefined;
    const header =
      typeof fundCnpj === 'string' ? await repository.latestFundHeader(fundCnpj) : null;
    if (header) {
      sources.push({
        source: 'xml_anbima',
        refDate: header.positionDate,
        values: fromFundHeader(header),
      });
    }
  }
  return sources;
}

const firstLoads = new Map<string, Promise<void>>();

/**
 * A primeira carga da ficha (pedido do usuário de 4/12/2026): enquanto o instrumento não tem ficha
 * nenhuma, o que o XML do administrador (e, na CCI, a servicer) já informa entra como a primeira
 * versão, com a fonte por campo e sem autor. Daí em diante a ficha é do analista: as carteiras
 * seguintes não mexem nela, nem para preencher o que ele apagou nem para corrigir o que ele mudou
 * (regra de dado 3: a precedência é declarada). Idempotente; o que não passa no catálogo, ou deixa
 * a ficha inconsistente, não entra.
 */
async function loadFirstVersion(instrumentId: string, now: Date): Promise<void> {
  const known = await repository.knownProfiles(instrumentId);
  if (known.length > 0) return;
  const category = await repository.currentCategory(instrumentId, now);
  if (!category || !hasProfile(category)) return;
  const first = firstVersion(category, await suggestionSources(instrumentId, category), now);
  if (!first) return;
  const plan = planRecordFact(known, {
    entityId: instrumentId,
    data: { category, ...first, recordedBy: null },
    validFrom: now,
    validTo: null,
    knownAt: now,
  });
  await repository.recordProfile(instrumentId, plan);
}

/** Uma carga por vez por instrumento: o Resumo e as Características abrem a ficha juntos. */
function ensureFirstVersion(instrumentId: string, now: Date): Promise<void> {
  const running = firstLoads.get(instrumentId);
  if (running) return running;
  const job = loadFirstVersion(instrumentId, now).finally(() => firstLoads.delete(instrumentId));
  firstLoads.set(instrumentId, job);
  return job;
}

export const instrumentProfileService = {
  /** A ficha que vale agora, com o catálogo de campos da categoria. */
  async profile(instrumentId: string, now = new Date()) {
    const category = await repository.currentCategory(instrumentId, now);
    if (!category) throw notFound();
    await ensureFirstVersion(instrumentId, now);
    const current = profileAt(await repository.knownProfiles(instrumentId), now);
    return {
      category,
      supported: hasProfile(category),
      groups: profileGroups(category),
      fields: current?.data.fields ?? {},
      fieldSources: current?.data.fieldSources ?? {},
      validFrom: current?.validFrom ?? null,
    };
  },

  async updateProfile(
    instrumentId: string,
    patch: Record<string, unknown>,
    effectiveFrom: string | null,
    by: string | null,
    now = new Date(),
    /** De onde vêm os valores: `manual` na tela; `sistema_anterior` na carga. */
    origin = 'manual',
  ) {
    const category = await repository.currentCategory(instrumentId, now);
    if (!category) throw notFound();
    if (!hasProfile(category)) {
      throw new AppError('Esta categoria ainda não tem ficha própria.', 409, {
        code: 'FICHA_SEM_CATALOGO',
      });
    }
    const checked = checkProfilePatch(category, patch);
    if (!checked.ok) {
      throw new AppError(`${checked.field}: ${checked.message}.`, 400, {
        code: 'CAMPO_DA_FICHA_INVALIDO',
      });
    }
    const from = effectiveFrom ? day(effectiveFrom) : now;
    if (from.getTime() > now.getTime()) {
      throw new AppError('A mudança não pode valer a partir do futuro.', 400, {
        code: 'VIGENCIA_FUTURA',
      });
    }
    // A primeira carga vem antes: a edição do analista é sempre a versão seguinte, nunca a primeira.
    await ensureFirstVersion(instrumentId, now);
    const known = await repository.knownProfiles(instrumentId);
    // Uma vigência anterior à primeira versão parte dela, para não perder o que a carga trouxe.
    const base = profileAt(known, from) ?? known[0];
    const edit = applyProfilePatch(
      base?.data.fields ?? {},
      base?.data.fieldSources ?? {},
      checked.values,
      { fonte: origin, autor: by, em: now.toISOString() },
    );
    const { changed } = edit;
    if (changed.length === 0) {
      throw new AppError('Nada mudou: os campos já têm esses valores.', 400, {
        code: 'SEM_MUDANCA',
      });
    }
    const consistent = checkProfileConsistency(category, edit.fields);
    if (!consistent.ok) {
      throw new AppError(`${consistent.field}: ${consistent.message}.`, 400, {
        code: 'FICHA_INCONSISTENTE',
      });
    }
    const plan = planRecordFact(known, {
      entityId: instrumentId,
      data: { category, fields: edit.fields, fieldSources: edit.fieldSources, recordedBy: by },
      validFrom: from,
      validTo: base?.validTo ?? null,
      knownAt: now,
    });
    await repository.recordProfile(instrumentId, plan);
    return { changed };
  },

  /* ------------------------------------ documentos ------------------------------------ */

  /**
   * Os documentos do ativo. O Cadastro pede só os `vigentes` (o que vale hoje: a versão mais nova
   * de cada tipo, dentro da validade; ata, relatório do agente e IPTU são fatos e ficam só no
   * histórico); `todos` traz também o resto. O histórico completo é da Governança do ativo.
   */
  async documents(instrumentId: string, show: 'vigentes' | 'todos' = 'vigentes', now = new Date()) {
    const all = await repository.listDocuments(instrumentId);
    const today = dayInSaoPaulo(now);
    const standings = documentStandings(
      all.map((d) => ({
        id: d.id,
        group: instrumentDocumentGroup(d.type),
        type: d.type,
        title: d.title,
        counterparty: null,
        refDate: d.refDate.toISOString().slice(0, 10),
        validTo: d.validTo ? d.validTo.toISOString().slice(0, 10) : null,
        createdAt: d.createdAt.toISOString(),
        withdrawn: d.withdrawnAt !== null,
      })),
      today,
    );
    const standingOf = (id: string): DocumentStanding => standings.get(id) ?? 'vigente';
    const rows = show === 'todos' ? all : all.filter((d) => isCurrentStanding(standingOf(d.id)));
    const names = await repository.userNames(
      [...new Set(rows.flatMap((r) => [r.createdBy, r.withdrawnBy]))].filter(
        (id): id is string => id !== null,
      ),
    );
    return {
      outside: countOutside(all.map((d) => standingOf(d.id))),
      documents: rows.map((row) => ({
        ...row,
        standing: standingOf(row.id),
        createdByName: row.createdBy ? (names.get(row.createdBy) ?? null) : null,
        withdrawnByName: row.withdrawnBy ? (names.get(row.withdrawnBy) ?? null) : null,
      })),
    };
  },

  async addDocument(
    instrumentId: string,
    input: { type: InstrumentDocumentType; title: string; refDate: string; validTo: string | null },
    file: { bytes: Buffer; name: string; type: string } | null,
    by: string | null,
    now = new Date(),
  ) {
    if (!(await repository.currentCategory(instrumentId, now))) throw notFound();
    if (!file) {
      throw new AppError('Anexe o arquivo do documento.', 400, { code: 'DOCUMENTO_VAZIO' });
    }
    if (!ALLOWED_FILE_TYPES.includes(file.type)) {
      throw new AppError('Formato não aceito: anexe PDF, imagem, Word ou Excel.', 400, {
        code: 'FORMATO_NAO_ACEITO',
      });
    }
    if (input.validTo && input.validTo < input.refDate) {
      throw new AppError('A validade é anterior à data do documento.', 400, {
        code: 'VALIDADE_INVALIDA',
      });
    }
    const sha = sha256Hex(file.bytes);
    await rawFileStore.put({
      key: rawFileKey('documentos', sha),
      bytes: file.bytes,
      contentType: file.type,
    });
    return repository.createDocument({
      instrumentId,
      type: input.type,
      title: input.title,
      refDate: day(input.refDate),
      validTo: input.validTo ? day(input.validTo) : null,
      fileName: file.name,
      fileSha256: sha,
      fileSize: file.bytes.length,
      fileType: file.type,
      createdBy: by,
    });
  },

  async documentFile(id: string) {
    const d = await repository.findDocument(id);
    if (!d || d.withdrawnAt) {
      throw new AppError('Documento não encontrado.', 404, { code: 'DOCUMENTO_NAO_ENCONTRADO' });
    }
    const bytes = await rawFileStore.get(rawFileKey('documentos', d.fileSha256));
    return { bytes, name: d.fileName, type: d.fileType };
  },

  async withdrawDocument(id: string, reason: string, by: string | null, now = new Date()) {
    const d = await repository.findDocument(id);
    if (!d) {
      throw new AppError('Documento não encontrado.', 404, { code: 'DOCUMENTO_NAO_ENCONTRADO' });
    }
    if (d.withdrawnAt) {
      throw new AppError('O documento já foi retirado.', 409, { code: 'DOCUMENTO_RETIRADO' });
    }
    await repository.withdrawDocument(id, by, reason, now);
  },
};
