import { dayInSaoPaulo } from '@shared/domain/calendar';
import {
  documentStandings,
  isCurrentStanding,
  type DocumentStanding,
} from '@shared/domain/fundDocuments';
import { AppError } from '@shared/errors';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as repository from '../repositories/fundExtrasRepository';
import {
  ALLOWED_FILE_TYPES,
  documentState,
  groupOfDocumentType,
  type FundDocumentType,
} from '../utils/fundDocuments';
import {
  checkFee,
  checkNoOpenTwin,
  checkTypeName,
  fichaFeeField,
  sortedSteps,
  type FeeStep,
} from '../utils/fundFees';
import { checkExtraProvider } from '../utils/fundProviders';

import { fundWriteService } from './fundWriteService';

export { ALLOWED_FILE_EXTENSIONS, MAX_FILE_BYTES } from '../utils/fundDocuments';

/**
 * Cadastro › Fundos: o cronograma de taxas e os documentos do fundo (27/11/2026). Tudo vale na
 * hora, com autor; nada se apaga.
 */

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const dayOf = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

/**
 * A taxa normal do fundo vai para o campo da ficha que o motor de receita lê (só a taxa normal:
 * a condição dos primeiros meses e as taxas de subclasse ficam no cronograma). Se a ficha já tem o
 * valor, não há o que registrar.
 */
async function mirrorToFicha(
  fundId: string,
  field: ReturnType<typeof fichaFeeField>,
  rate: number | null,
  by: string | null,
  now: Date,
) {
  if (!field) return;
  try {
    await fundWriteService.update(fundId, { [field]: rate }, [], null, by, now);
  } catch (error) {
    const code = error instanceof AppError ? error.code : null;
    if (code !== 'SEM_MUDANCA' && code !== 'CADASTRO_FORA_DE_VIGENCIA') throw error;
  }
}

const fundNotFound = () => new AppError('Fundo não encontrado.', 404, { code: 'FUND_NOT_FOUND' });

export const fundExtrasService = {
  /* ------------------------------------ tipos de taxa ------------------------------------ */

  feeTypes: () => repository.feeTypes(),

  async addFeeType(name: string, by: string | null) {
    const check = checkTypeName(name);
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    await repository.feeTypes(); // garante os padrões antes de conferir o código
    if (await repository.findFeeTypeByCode(check.code)) {
      throw new AppError('Já existe um tipo de taxa com este nome.', 409, {
        code: 'TIPO_JA_EXISTE',
      });
    }
    return repository.createFeeType({ code: check.code, name: check.name, createdBy: by });
  },

  /** Renomeia ou inativa um tipo criado pela pessoa. Os padrões do sistema não mudam. */
  async updateFeeType(id: string, patch: { name?: string; active?: boolean }) {
    const type = await repository.findFeeType(id);
    if (!type)
      throw new AppError('Tipo de taxa não encontrado.', 404, { code: 'TIPO_NAO_ENCONTRADO' });
    if (type.builtIn) {
      throw new AppError('Os tipos padrão do sistema não se renomeiam nem se inativam.', 409, {
        code: 'TIPO_PADRAO',
      });
    }
    const data: { name?: string; active?: boolean } = {};
    if (patch.name !== undefined) {
      const check = checkTypeName(patch.name);
      if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
      data.name = check.name;
    }
    if (patch.active !== undefined) data.active = patch.active;
    if (Object.keys(data).length === 0) {
      throw new AppError('Nada mudou.', 400, { code: 'SEM_MUDANCA' });
    }
    await repository.updateFeeType(id, data);
  },

  /* ------------------------------------ taxas ------------------------------------ */

  async fees(fundId: string) {
    if (!(await repository.fundExists(fundId))) throw fundNotFound();
    const [fees, classNames] = await Promise.all([
      repository.feesOf(fundId),
      repository.classNames(fundId),
    ]);
    return { fees, classNames };
  },

  async addFee(
    fundId: string,
    input: {
      typeId: string;
      classId: string | null;
      rate: number | null;
      base: string;
      minMonthly: number | null;
      steps: readonly FeeStep[];
      notes: string | null;
      validFrom: string | null;
    },
    by: string | null,
    now = new Date(),
  ) {
    if (!(await repository.fundExists(fundId))) throw fundNotFound();
    const type = await repository.findFeeType(input.typeId);
    if (!type || !type.active) {
      throw new AppError('Tipo de taxa não encontrado, ou inativo.', 400, {
        code: 'TIPO_INVALIDO',
      });
    }
    if (input.classId && !(await repository.classBelongsTo(input.classId, fundId))) {
      throw new AppError('A subclasse não é deste fundo.', 400, { code: 'CLASSE_DE_OUTRO_FUNDO' });
    }
    const validFrom = input.validFrom ?? dayInSaoPaulo(now);
    const check = checkFee({ ...input, validFrom });
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    const twin = checkNoOpenTwin(input.typeId, input.classId, await repository.openFeesOf(fundId));
    if (!twin.ok) throw new AppError(twin.message, 409, { code: twin.code });
    const id = await repository.createFee({
      fundId,
      classId: input.classId,
      typeId: input.typeId,
      rate: input.rate,
      base: input.base,
      minMonthly: input.minMonthly,
      steps: sortedSteps(input.steps),
      notes: input.notes,
      validFrom,
      createdBy: by,
    });
    if (validFrom <= dayInSaoPaulo(now)) {
      await mirrorToFicha(fundId, fichaFeeField(type.code, input.classId), input.rate, by, now);
    }
    return id;
  },

  async endFee(feeId: string, until: string | null, by: string | null, now = new Date()) {
    const fee = await repository.findFee(feeId);
    if (!fee || fee.validTo) {
      throw new AppError('Taxa não encontrada, ou já encerrada.', 404, {
        code: 'TAXA_NAO_ENCONTRADA',
      });
    }
    const end = until ?? dayInSaoPaulo(now);
    if (day(end).getTime() < fee.validFrom.getTime()) {
      throw new AppError('O fim da taxa não pode ser antes do começo dela.', 400, {
        code: 'DATA_DE_ENCERRAMENTO_INVALIDA',
      });
    }
    await repository.endFee(feeId, end, by, now);
    if (end <= dayInSaoPaulo(now)) {
      const type = await repository.findFeeType(fee.typeId);
      if (type) {
        await mirrorToFicha(fee.fundId, fichaFeeField(type.code, fee.classId), null, by, now);
      }
    }
  },

  /* ------------------------------------ outros prestadores ------------------------------------ */

  async extraProviders(fundId: string) {
    if (!(await repository.fundExists(fundId))) throw fundNotFound();
    return repository.extraProvidersOf(fundId);
  },

  async addExtraProvider(
    fundId: string,
    input: { role: string; cnpj: string; name: string; validFrom: string | null },
    by: string | null,
    now = new Date(),
  ) {
    if (!(await repository.fundExists(fundId))) throw fundNotFound();
    const today = dayInSaoPaulo(now);
    const validFrom = input.validFrom ?? today;
    const open = (await repository.extraProvidersOf(fundId)).filter((p) => p.validTo === null);
    const check = checkExtraProvider({ ...input, validFrom }, open, today);
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    return repository.createExtraProvider({
      fundId,
      role: check.role,
      cnpj: input.cnpj,
      name: input.name.trim(),
      validFrom,
      createdBy: by,
    });
  },

  async endExtraProvider(id: string, until: string | null, by: string | null, now = new Date()) {
    const provider = await repository.findExtraProvider(id);
    if (!provider || provider.validTo) {
      throw new AppError('Prestador não encontrado, ou já encerrado.', 404, {
        code: 'PRESTADOR_NAO_ENCONTRADO',
      });
    }
    const today = dayInSaoPaulo(now);
    const end = until ?? today;
    if (end > today || day(end).getTime() < provider.validFrom.getTime()) {
      throw new AppError('O fim do prestador fica entre o começo dele e hoje.', 400, {
        code: 'DATA_DE_ENCERRAMENTO_INVALIDA',
      });
    }
    await repository.endExtraProvider(id, end, by, now);
  },

  /* ------------------------------------ documentos ------------------------------------ */

  /**
   * Os documentos do fundo. O Cadastro pede só os `vigentes` (o que vale hoje: a versão mais nova
   * de cada tipo, dentro da validade, sem comunicado nem retirado); `todos` traz também o resto.
   * O histórico completo é da Agenda do fundo (Gestão › Fundos › Governança).
   */
  async documents(fundId: string, show: 'vigentes' | 'todos' = 'vigentes', now = new Date()) {
    if (!(await repository.fundExists(fundId))) throw fundNotFound();
    const all = await repository.documentsOf(fundId);
    const today = dayInSaoPaulo(now);
    const standings = documentStandings(
      all.map((d) => ({
        id: d.id,
        group: d.group,
        type: d.type,
        title: d.title,
        counterparty: d.counterparty,
        refDate: d.refDate.toISOString().slice(0, 10),
        validTo: dayOf(d.validTo),
        createdAt: d.createdAt.toISOString(),
        withdrawn: d.withdrawnAt !== null,
      })),
      today,
    );
    const standingOf = (id: string): DocumentStanding => standings.get(id) ?? 'vigente';
    const current = all.filter((d) => isCurrentStanding(standingOf(d.id)));
    const documents = show === 'todos' ? all : current;
    const outside = { vencidos: 0, substituidos: 0, retirados: 0, comunicados: 0 };
    for (const d of all) {
      const standing = standingOf(d.id);
      if (standing === 'vencido') outside.vencidos += 1;
      else if (standing === 'substituido') outside.substituidos += 1;
      else if (standing === 'retirado') outside.retirados += 1;
      else if (standing === 'publicado') outside.comunicados += 1;
    }
    const people = await repository.userNames(
      documents.flatMap((d) => [d.createdBy, d.withdrawnBy]),
    );
    return {
      documents,
      people,
      outside,
      standingOf,
      stateOf: (validTo: Date | null) => documentState(dayOf(validTo), today),
    };
  },

  async addDocument(
    fundId: string,
    input: { type: FundDocumentType; title: string; refDate: string; validTo: string | null },
    file: { bytes: Buffer; name: string; type: string } | null,
    by: string | null,
  ) {
    if (!(await repository.fundExists(fundId))) throw fundNotFound();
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
      fundId,
      group: groupOfDocumentType(input.type),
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
    if (!d?.fileSha256 || d.withdrawnAt) {
      throw new AppError('Documento não encontrado.', 404, { code: 'DOCUMENTO_NAO_ENCONTRADO' });
    }
    const bytes = await rawFileStore.get(rawFileKey('documentos', d.fileSha256));
    return {
      bytes,
      name: d.fileName ?? 'documento',
      type: d.fileType ?? 'application/octet-stream',
    };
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
