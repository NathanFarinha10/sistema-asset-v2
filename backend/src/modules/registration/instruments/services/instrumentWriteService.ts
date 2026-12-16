import { openApprovalRequest } from '@shared/database/approvalRequests';
import { fundIdsInScope } from '@shared/database/managerScope';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { isValidCnpj } from '@shared/domain/cnpj';
import type { DataSource, IdentifierKind } from '@shared/domain/identity';
import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';
import { domainEvents } from '@shared/events/domainEvents';

import * as repository from '../repositories/instrumentWriteRepository';
import type { InstrumentCategory } from '../types/instrument.types';
import {
  applyEdit,
  checkIdentifier,
  newInstrumentFields,
  type InstrumentPatch,
} from '../utils/edit';
import { checkMerge, repointedCount, type MergeRecord } from '../utils/merge';

/**
 * A escrita de Cadastro › Instrumentos (ADR 0005; pacote cadastro-mestre). Editar campo e
 * identificador vale na hora, com autor e histórico. Unir e separar passam pelo segundo olho
 * (decisão do usuário de 10/11/2026): aqui se abre o pedido, e a aprovação executa.
 */

export const MERGE_KIND = 'uniao_de_cadastro';
export const SPLIT_KIND = 'separacao_de_cadastro';

const QUOTA_CATEGORIES = new Set(['cota_fidc', 'cota_fii', 'cota_fundo']);

const notFound = () =>
  new AppError('Instrumento não encontrado.', 404, { code: 'INSTRUMENT_NOT_FOUND' });

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/** O CNPJ do emissor confere? Digitado errado, viraria um emissor que não existe. */
function checkIssuerCnpj(cnpj: string | null | undefined) {
  if (cnpj && !isValidCnpj(cnpj)) {
    throw new AppError('CNPJ do emissor inválido: confira os dígitos.', 400, {
      code: 'CNPJ_INVALIDO',
    });
  }
}

/** A versão que vale num instante, entre as que o sistema conhece hoje. */
function versionAt(known: Awaited<ReturnType<typeof repository.knownVersions>>, at: Date) {
  return known.find(
    (row) =>
      row.validFrom.getTime() <= at.getTime() &&
      (row.validTo === null || row.validTo.getTime() > at.getTime()),
  );
}

/** As pendências da fila que o estado novo do cadastro resolve. */
function resolvedBy(
  fields: { category: string; issuerCnpj: string | null },
  identifierKinds: string[],
): string[] {
  const identified = Boolean(fields.issuerCnpj) || identifierKinds.includes('isin');
  return QUOTA_CATEGORIES.has(fields.category) && identified ? ['cota_sem_cnpj'] : [];
}

async function checkedIdentifier(
  input: { kind: IdentifierKind; value: string; source?: DataSource },
  category: InstrumentCategory,
  now: Date,
  ownId: string | null,
) {
  const check = checkIdentifier(input.kind, input.value, category, input.source);
  if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
  const owner = await repository.identifierOwner(input.kind, check.value, check.source, now);
  if (owner && owner !== ownId) {
    const name = await repository.instrumentName(owner);
    throw new AppError(
      `Este identificador já é de "${name ?? 'outro cadastro'}". Se for o mesmo papel, peça a união dos dois cadastros.`,
      409,
      { code: 'IDENTIFICADOR_COM_DONO', details: { instrumento_id: owner } },
    );
  }
  if (owner === ownId && ownId) {
    throw new AppError('O instrumento já tem este identificador.', 409, {
      code: 'IDENTIFICADOR_REPETIDO',
    });
  }
  return { kind: input.kind, value: check.value, source: check.source };
}

/**
 * Avisa que o cadastro ganhou identificadores: a ingestão relê as carteiras em que o papel
 * estava sem par, e a pendência "Papel do arquivo sem cadastro" se fecha sozinha. O cadastro
 * não sabe quem escuta (módulo não importa módulo).
 */
async function announceIdentifiers(
  instrumentId: string,
  identifiers: { kind: IdentifierKind; value: string }[],
) {
  if (identifiers.length === 0) return;
  await domainEvents.emit('cadastro.identificadores_incluidos', {
    instrumentId,
    identifiers: identifiers.map((i) => `${i.kind}:${i.value}`),
  });
}

async function sideOf(id: string, now: Date) {
  const version = versionAt(await repository.knownVersions(id), now);
  if (!version) {
    throw new AppError('Um dos cadastros não está vigente hoje.', 409, {
      code: 'CADASTRO_FORA_DE_VIGENCIA',
    });
  }
  return { id, name: version.data.name, mold: version.data.mold };
}

export const instrumentWriteService = {
  async create(
    input: {
      name: string;
      category: InstrumentCategory;
      issuerCnpj: string | null;
      notes: string | null;
      validFrom: string | null;
      identifiers: { kind: IdentifierKind; value: string; source?: DataSource }[];
    },
    by: string | null,
    now = new Date(),
  ) {
    checkIssuerCnpj(input.issuerCnpj);
    const { fields, fieldSources } = newInstrumentFields(input, { author: by, at: now });
    const identifiers = [];
    for (const identifier of input.identifiers) {
      identifiers.push(await checkedIdentifier(identifier, input.category, now, null));
    }
    const keys = identifiers.map((i) => `${i.kind}|${i.value}|${i.source}`);
    if (new Set(keys).size !== keys.length) {
      throw new AppError('O mesmo identificador foi informado duas vezes.', 400, {
        code: 'IDENTIFICADOR_REPETIDO',
      });
    }
    const validFrom = input.validFrom ? day(input.validFrom) : now;
    if (validFrom.getTime() > now.getTime()) {
      throw new AppError('A vigência não pode começar no futuro.', 400, {
        code: 'VIGENCIA_FUTURA',
      });
    }
    const id = await repository.createInstrument({
      fields,
      fieldSources,
      identifiers,
      validFrom,
      by,
      now,
    });
    await announceIdentifiers(id, identifiers);
    return id;
  },

  /**
   * Edita os campos a partir de uma data (padrão: agora). A mudança vale até o fim da versão
   * que estava em vigor naquela data, para não passar por cima de uma mudança posterior.
   */
  async update(
    id: string,
    patch: InstrumentPatch,
    effectiveFrom: string | null,
    by: string | null,
    now = new Date(),
  ) {
    checkIssuerCnpj(patch.issuerCnpj);
    const known = await repository.knownVersions(id);
    if (known.length === 0) throw notFound();
    const from = effectiveFrom ? day(effectiveFrom) : now;
    if (from.getTime() > now.getTime()) {
      throw new AppError('A mudança não pode valer a partir do futuro.', 400, {
        code: 'VIGENCIA_FUTURA',
      });
    }
    const base = versionAt(known, from);
    if (!base) {
      throw new AppError('O instrumento não estava vigente nessa data.', 409, {
        code: 'CADASTRO_FORA_DE_VIGENCIA',
      });
    }
    const edit = applyEdit(base.data, base.data.fieldSources, patch, { author: by, at: now });
    if (edit.changed.length === 0) {
      throw new AppError('Nada mudou: os campos já têm esses valores.', 400, {
        code: 'SEM_MUDANCA',
      });
    }
    const kinds = (await repository.openIdentifiers(id)).map((i) => i.kind);
    await repository.recordVersion({
      instrumentId: id,
      known,
      fields: edit.fields,
      fieldSources: edit.fieldSources,
      validFrom: from,
      validTo: base.validTo,
      by,
      now,
      resolvedPendencies: resolvedBy(edit.fields, kinds),
    });
    return { changed: edit.changed };
  },

  async addIdentifier(
    id: string,
    input: { kind: IdentifierKind; value: string; source?: DataSource },
    by: string | null,
    now = new Date(),
  ) {
    const current = versionAt(await repository.knownVersions(id), now);
    if (!current) throw notFound();
    const identifier = await checkedIdentifier(input, current.data.category, now, id);
    const kinds = [...(await repository.openIdentifiers(id)).map((i) => i.kind), identifier.kind];
    const created = await repository.addIdentifier({
      instrumentId: id,
      identifier,
      by,
      now,
      resolvedPendencies: resolvedBy(current.data, kinds),
    });
    await announceIdentifiers(id, [identifier]);
    return created;
  },

  async endIdentifier(id: string, identifierId: string, by: string | null, now = new Date()) {
    const row = await repository.findOpenIdentifier(identifierId);
    if (!row || row.instrumentId !== id) {
      throw new AppError('Identificador não encontrado, ou já encerrado.', 404, {
        code: 'IDENTIFICADOR_NAO_ENCONTRADO',
      });
    }
    await repository.endIdentifier(identifierId, by, now);
  },

  /**
   * Encerra um cadastro criado à mão que ninguém usa (pacote, regra 11: o que veio de carteira
   * voltaria na ingestão seguinte; esse se une, não se exclui).
   */
  async end(id: string, by: string | null, now = new Date()) {
    const known = await repository.knownVersions(id);
    if (!versionAt(known, now)) throw notFound();
    if (!(await repository.createdBy(id))) {
      throw new AppError(
        'Só o cadastro criado à mão se encerra. O que veio de carteira se une a outro.',
        409,
        { code: 'NAO_E_MANUAL' },
      );
    }
    const usage = await repository.usage(id);
    const references =
      usage.adminLines +
      usage.boletas +
      usage.fundMovements +
      usage.operations +
      usage.committeeItems;
    if (references > 0) {
      throw new AppError(
        'Há carteiras, boletas, movimentações ou operações apontando para este cadastro: una-o a outro.',
        409,
        { code: 'CADASTRO_EM_USO' },
      );
    }
    await repository.endInstrument({ instrumentId: id, known, by, now });
  },

  /**
   * O que a ficha de edição mostra: identificadores com id, histórico, uso e uniões. O cadastro do
   * instrumento é aberto, mas "onde é usado" é contagem por fundo: só conta os fundos que o escopo
   * por gestora alcança.
   */
  async record(id: string, scope: ManagerScope) {
    if (!(await repository.instrumentExists(id))) throw notFound();
    const allowed = await fundIdsInScope(scope);
    const [manual, identifiers, history, usage, merges] = await Promise.all([
      repository.createdBy(id).then(Boolean),
      repository.openIdentifiers(id),
      repository.history(id),
      repository.usageInFunds(id, allowed === null ? null : [...allowed]),
      repository.mergesOf(id),
    ]);
    const names = new Map<string, string>();
    for (const merge of merges) {
      for (const other of [merge.originInstrumentId, merge.targetInstrumentId]) {
        if (!names.has(other)) names.set(other, (await repository.instrumentName(other)) ?? '—');
      }
    }
    const people = await repository.userNames(
      merges.flatMap((m) => [m.requestedBy, m.approvedBy, m.undoneBy]),
    );
    return { manual, identifiers, history, usage, merges, names, people };
  },

  /** Pede a união: os cadastros de `originIds` saem e tudo passa para `targetId`. */
  async requestMerge(
    input: { originIds: string[]; targetId: string; proposalId: string | null; reason: string },
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const target = await sideOf(input.targetId, now);
    const origins = [];
    for (const id of input.originIds) origins.push(await sideOf(id, now));
    const check = checkMerge(origins, target);
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    const counts = await repository.referenceCounts([...input.originIds, input.targetId]);
    const refs = (id: string) => `${counts.get(id) ?? 0} referência(s)`;
    const requestId = await openApprovalRequest({
      kind: MERGE_KIND,
      subjectType: 'instrumento',
      subjectId: input.targetId,
      subjectLabel: `Unir ${origins.map((o) => `"${o.name}"`).join(', ')} em "${target.name}"`,
      fundId: null,
      payload: {
        origin_ids: input.originIds,
        target_id: input.targetId,
        proposal_id: input.proposalId,
      },
      before: {
        itens: [
          ...origins.map((o) => ({ rotulo: 'Sai', valor: `${o.name} · ${refs(o.id)}` })),
          { rotulo: 'Fica', valor: `${target.name} · ${refs(target.id)}` },
        ],
      },
      after: {
        efeito:
          'Os identificadores e as referências (carteiras do administrador, boletas, movimentações, operações) passam para o cadastro que fica, que mantém nome e categoria. O que sai deixa de valer, e a união pode ser desfeita.',
      },
      reason: input.reason,
      requestedBy: by,
      openKey: `uniao:${input.proposalId ?? [...input.originIds].sort().join('+')}`,
    });
    return { requestId };
  },

  /** Decide uma proposta de união: rejeitar vale na hora; unir abre o pedido de aprovação. */
  async decideProposal(
    proposalId: string,
    input: { decision: 'unir' | 'rejeitar'; targetId: string | null; reason: string },
    by: string | null,
    now = new Date(),
  ) {
    const proposal = await repository.findProposal(proposalId);
    if (!proposal) {
      throw new AppError('Proposta não encontrada.', 404, { code: 'PROPOSTA_NAO_ENCONTRADA' });
    }
    if (proposal.status !== 'PENDING') {
      throw new AppError('A proposta já foi decidida.', 409, { code: 'PROPOSTA_DECIDIDA' });
    }
    if (input.decision === 'rejeitar') {
      await repository.rejectProposal(proposalId, by, input.reason, now);
      return { requestId: null };
    }
    const targetId = input.targetId ?? proposal.targetInstrumentId;
    if (!targetId || !proposal.members.some((m) => m.instrumentId === targetId)) {
      throw new AppError('Escolha, entre os cadastros da proposta, o que fica.', 400, {
        code: 'DESTINO_OBRIGATORIO',
      });
    }
    // Saem os que entram na união; o candidato que não foi escolhido como destino não muda.
    const originIds = proposal.members
      .filter((m) => m.role === 'MEMBER' && m.instrumentId !== targetId)
      .map((m) => m.instrumentId);
    return this.requestMerge({ originIds, targetId, proposalId, reason: input.reason }, by, now);
  },

  /** Pede a separação: desfazer uma união registrada. */
  async requestSplit(mergeId: string, reason: string, by: string | null) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const merge = await repository.findMerge(mergeId);
    if (!merge) throw new AppError('União não encontrada.', 404, { code: 'UNIAO_NAO_ENCONTRADA' });
    if (merge.undoneAt) {
      throw new AppError('Esta união já foi desfeita.', 409, { code: 'UNIAO_DESFEITA' });
    }
    const [origin, target] = await Promise.all([
      repository.instrumentName(merge.originInstrumentId),
      repository.instrumentName(merge.targetInstrumentId),
    ]);
    const moved = repointedCount(merge.moved as unknown as MergeRecord);
    const requestId = await openApprovalRequest({
      kind: SPLIT_KIND,
      subjectType: 'instrumento',
      subjectId: merge.targetInstrumentId,
      subjectLabel: `Separar "${origin ?? '—'}" de "${target ?? '—'}"`,
      fundId: null,
      payload: { merge_id: mergeId },
      before: {
        itens: [
          { rotulo: 'Unido em', valor: merge.mergedAt.toISOString().slice(0, 10) },
          { rotulo: 'Motivo da união', valor: merge.reason },
          { rotulo: 'Referências movidas', valor: String(moved) },
        ],
      },
      after: {
        efeito:
          'O cadastro que saiu volta a valer, com os identificadores e as referências que a união moveu. O que nasceu no destino depois da união fica com ele.',
      },
      reason,
      requestedBy: by,
      openKey: `separacao:${mergeId}`,
    });
    return { requestId };
  },
};

/** Os executores dos pedidos, registrados no `app.ts` para o módulo de Aprovações. */
export const mergeExecutor: ApprovalExecutor = {
  kind: MERGE_KIND,
  label: 'União de cadastros',
  capability: 'editar_cadastro',
  whereToSee: (request) => `/cadastro/instrumentos?instrumento=${request.subjectId}`,
  async execute(request) {
    const payload = request.payload as {
      origin_ids: string[];
      target_id: string;
      proposal_id: string | null;
    };
    const now = new Date();
    // Confere de novo: o cadastro pode ter mudado desde o pedido.
    const target = await sideOf(payload.target_id, now);
    const origins = [];
    for (const id of payload.origin_ids) {
      if (await repository.activeMergeOfOrigin(id)) {
        throw new AppError('Um dos cadastros já saiu em outra união.', 409, {
          code: 'JA_UNIDO',
        });
      }
      origins.push(await sideOf(id, now));
    }
    const check = checkMerge(origins, target);
    if (!check.ok) throw new AppError(check.message, 409, { code: check.code });
    const merges = await repository.executeMerge({
      originIds: payload.origin_ids,
      targetId: payload.target_id,
      proposalId: payload.proposal_id,
      reason: request.reason,
      requestedBy: request.requestedBy,
      approvedBy: request.approvedBy,
      now,
    });
    return {
      unioes: merges.map((m) => m.mergeId),
      referencias_movidas: merges.reduce((sum, m) => sum + repointedCount(m.record), 0),
    };
  },
};

export const splitExecutor: ApprovalExecutor = {
  kind: SPLIT_KIND,
  label: 'Separação de cadastros',
  capability: 'editar_cadastro',
  whereToSee: (request) => `/cadastro/instrumentos?instrumento=${request.subjectId}`,
  async execute(request) {
    const { merge_id: mergeId } = request.payload as { merge_id: string };
    const merge = await repository.findMerge(mergeId);
    if (!merge || merge.undoneAt) {
      throw new AppError('Esta união não existe mais, ou já foi desfeita.', 409, {
        code: 'UNIAO_DESFEITA',
      });
    }
    await repository.undoMerge({
      mergeId,
      record: merge.moved as unknown as MergeRecord,
      originId: merge.originInstrumentId,
      targetId: merge.targetInstrumentId,
      reason: request.reason,
      by: request.approvedBy,
      now: new Date(),
    });
    return { uniao_desfeita: mergeId };
  },
};
