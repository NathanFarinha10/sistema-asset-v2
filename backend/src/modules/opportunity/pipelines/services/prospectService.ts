import type { WorkItemDraft } from '@shared/database/workQueue';
import { areaLabel } from '@shared/domain/areas';
import { AppError } from '@shared/errors';

import { queueOwners, toDay, toNumber, userExists } from '../repositories/pipelineRepository';
import * as repository from '../repositories/prospectRepository';
import type { AssignBody } from '../schemas/pipelineSchemas';
import type {
  CreateProspectBody,
  MoveProspectBody,
  OpinionBody,
  UpdateProspectBody,
} from '../schemas/prospectSchemas';
import { planAssign } from '../utils/pipelineRules';
import {
  applyDetails,
  categoryLabel,
  classSpecOf,
  currentOpinions,
  PROSPECT_STAGES,
  planOpinion,
  planProspectMove,
  prospectBoard,
  prospectCriteria,
  prospectStageLabel,
  readDetails,
  type ProspectFacts,
  WON_STAGE,
  LOST_STAGE,
} from '../utils/prospectRules';

/**
 * Novos Ativos (pedido do usuário de 17/11/2026): o ativo em análise no fluxo único, com o
 * parecer obrigatório das etapas de análise e uma ficha por classe de ativo. Escrever pede
 * `analisar_novos_ativos` (na rota).
 */

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const fail = (status: number, code: string, message: string) =>
  new AppError(message, status, { code });
const notFound = () => fail(404, 'ATIVO_NAO_ENCONTRADO', 'Ativo em análise não encontrado.');

type Row = NonNullable<Awaited<ReturnType<typeof repository.findProspect>>>;

/** O que o ativo já tem, para os critérios. */
function factsOf(row: Row): ProspectFacts {
  return {
    opinionStages: [...new Set(row.opinions.map((o) => o.stage))],
    counterpartyName: row.counterpartyName,
    amount: toNumber(row.amount),
    code: row.code,
    indexer: row.indexer,
    rate: toNumber(row.rate),
    maturityDate: toDay(row.maturityDate),
    recommendation: row.recommendation,
  };
}

function checkCategory(assetClass: string, category: string | undefined) {
  if (
    category !== undefined &&
    !classSpecOf(assetClass).categories.some((c) => c.id === category)
  ) {
    throw fail(400, 'CATEGORIA_INVALIDA', 'Esta categoria não é desta classe de ativo.');
  }
}

/** A ficha pedida, conferida contra o catálogo da classe. */
function checkDetails(
  assetClass: string,
  current: Record<string, string | number | boolean>,
  patch: Record<string, unknown> | undefined,
) {
  if (!patch) return current;
  const result = applyDetails(assetClass, current, patch);
  if (!result.ok) {
    throw fail(400, 'FICHA_INVALIDA', `${result.field}: ${result.message}.`);
  }
  return result.details;
}

/** O item de Atividades que entrega o ativo em análise a uma pessoa ou a uma fila. */
function prospectItem(
  row: { id: string; title: string; categoryLabel: string; stage: string },
  queue: string | null,
  handover: { assigneeId: string | null; note: string | null },
): WorkItemDraft {
  return {
    origin: repository.PROSPECT_ORIGIN,
    kind: 'ativo_em_analise',
    title: `Ativo em análise: ${row.title}`,
    description: [row.categoryLabel, `Etapa: ${prospectStageLabel(row.stage)}`, handover.note]
      .filter(Boolean)
      .join(' · '),
    areaSlug: queue,
    assigneeId: handover.assigneeId,
    priority: 'MEDIUM',
    dueDate: null,
    subjectType: 'ativo',
    subjectId: row.id,
    subjectLabel: row.title,
    fundId: null,
    details: { ativo_id: row.id, rota: `/oportunidades/novos-ativos?ativo=${row.id}` },
    sourceRef: { ativo_id: row.id },
    dedupeKey: repository.prospectQueueKey(row.id),
  };
}

export const prospectService = {
  async list(assetClass?: string) {
    const rows = await repository.listProspects(assetClass);
    const summary = prospectBoard(
      rows.map((r) => ({ stage: r.stage, amount: toNumber(r.amount) })),
    );
    const owners = await repository.userNames(rows.flatMap((r) => (r.ownerId ? [r.ownerId] : [])));
    // No ativo entregue a uma fila, quem responde é quem puxou o item (nulo até puxarem).
    const pulled = await queueOwners(rows.filter((r) => r.ownerAreaSlug).map((r) => r.id));
    return { summary, rows, owners, pulled };
  },

  async detail(id: string) {
    const row = await repository.findProspect(id);
    if (!row) throw notFound();
    const facts = factsOf(row);
    const pulled = row.ownerAreaSlug ? (await queueOwners([row.id])).get(row.id) : undefined;
    const users = await repository.userNames(
      [
        row.ownerId,
        pulled?.assignee?.id,
        ...row.stageEvents.map((e) => e.by),
        ...row.opinions.map((o) => o.by),
        ...row.documents.flatMap((d) => [d.createdBy, d.withdrawnBy]),
      ].filter((x): x is string => !!x),
    );
    const criteria = [...PROSPECT_STAGES.map((s) => s.id), WON_STAGE].map((stage) => ({
      stage,
      // A recomendação se digita ao mover: aqui ela conta como ainda não escrita.
      items: prospectCriteria(row.assetClass, stage, { ...facts, recommendation: null }).filter(
        (c) => c.id !== 'recomendacao',
      ),
    }));
    const instrument = row.instrumentId ? await repository.instrumentName(row.instrumentId) : null;
    return {
      row,
      criteria,
      users,
      instrument,
      pulledBy: pulled?.assignee ?? null,
      details: readDetails(row.details),
      opinions: currentOpinions(row.opinions),
    };
  },

  async create(body: CreateProspectBody, by: string | null) {
    checkCategory(body.classe, body.categoria);
    const spec = classSpecOf(body.classe);
    return repository.createProspect(
      {
        assetClass: body.classe,
        title: body.titulo,
        category: body.categoria,
        counterpartyName: body.contraparte ?? null,
        counterpartyCnpj: body.contraparte_cnpj ?? null,
        code: body.codigo ?? null,
        indexer: body.indexador ?? null,
        rate: body.taxa ?? null,
        maturityDate: body.vencimento ? day(body.vencimento) : null,
        amount: body.valor ?? null,
        desk: spec.desk,
        ownerId: body.responsavel_id ?? by,
        details: checkDetails(body.classe, {}, body.ficha),
        notes: body.observacoes ?? null,
        createdBy: by,
      },
      PROSPECT_STAGES[0].id,
    );
  },

  async update(id: string, body: UpdateProspectBody) {
    const row = await repository.findProspect(id);
    if (!row) throw notFound();
    checkCategory(row.assetClass, body.categoria);
    if (body.instrumento_id && !(await repository.instrumentExists(body.instrumento_id))) {
      throw fail(400, 'INSTRUMENTO_NAO_ENCONTRADO', 'O instrumento não existe no Cadastro.');
    }
    await repository.updateProspect(id, {
      ...(body.titulo !== undefined ? { title: body.titulo } : {}),
      ...(body.categoria !== undefined ? { category: body.categoria } : {}),
      ...(body.contraparte !== undefined ? { counterpartyName: body.contraparte } : {}),
      ...(body.contraparte_cnpj !== undefined ? { counterpartyCnpj: body.contraparte_cnpj } : {}),
      ...(body.codigo !== undefined ? { code: body.codigo } : {}),
      ...(body.indexador !== undefined ? { indexer: body.indexador } : {}),
      ...(body.taxa !== undefined ? { rate: body.taxa } : {}),
      ...(body.vencimento !== undefined
        ? { maturityDate: body.vencimento ? day(body.vencimento) : null }
        : {}),
      ...(body.valor !== undefined ? { amount: body.valor } : {}),
      ...(body.responsavel_id !== undefined ? { ownerId: body.responsavel_id } : {}),
      ...(body.ficha !== undefined
        ? { details: checkDetails(row.assetClass, readDetails(row.details), body.ficha) }
        : {}),
      ...(body.observacoes !== undefined ? { notes: body.observacoes } : {}),
      ...(body.instrumento_id !== undefined ? { instrumentId: body.instrumento_id } : {}),
    });
  },

  async move(id: string, body: MoveProspectBody, by: string | null, now = new Date()) {
    const row = await repository.findProspect(id);
    if (!row) throw notFound();
    const plan = planProspectMove(
      row.assetClass,
      row.stage,
      body.etapa,
      { reason: body.motivo, recommendation: body.recomendacao },
      factsOf(row),
      now,
    );
    if (!plan.ok) throw fail(plan.code === 'MESMA_ETAPA' ? 409 : 400, plan.code, plan.message);
    await repository.moveProspect({
      id,
      from: row.stage,
      to: body.etapa,
      closedAt: plan.closedAt,
      lostReason: plan.lostReason,
      recommendation: plan.recommendation,
      closeItem:
        body.etapa === WON_STAGE ? 'RESOLVED' : body.etapa === LOST_STAGE ? 'CANCELED' : null,
      note: body.nota ?? null,
      by,
      now,
    });
  },

  /**
   * O parecer de uma etapa (Análise do Ativo e Viabilidade, Due Diligence ou Análise Final):
   * obrigatório para seguir. O parecer novo da mesma etapa vale no lugar do anterior, que fica.
   */
  async addOpinion(id: string, body: OpinionBody, by: string | null, now = new Date()) {
    const row = await repository.findProspect(id);
    if (!row) throw notFound();
    const plan = planOpinion(row.stage, body.etapa, body.texto);
    if (!plan.ok) throw fail(plan.code === 'ATIVO_ENCERRADO' ? 409 : 400, plan.code, plan.message);
    return repository.addOpinion({
      prospectId: id,
      stage: body.etapa,
      verdict: body.resultado,
      text: plan.text,
      by,
      at: now,
    });
  },

  /**
   * Atribui o ativo a outra pessoa ou fila (8/12/2026). A atividade do responsável anterior é
   * cancelada, com o motivo, e abre-se a do novo: nas tarefas da pessoa ou na fila da área.
   */
  async assign(id: string, body: AssignBody, by: string | null, now = new Date()) {
    const row = await repository.findProspect(id);
    if (!row) throw notFound();
    if (row.closedAt) throw fail(409, 'ATIVO_ENCERRADO', 'O ativo está encerrado.');
    const owners = await queueOwners([row.id]);
    const pulledBy = owners.get(row.id)?.assignee?.id ?? null;
    const plan = planAssign({
      queue: body.responsavel_fila ?? null,
      userId: body.responsavel_id ?? null,
      current: { ownerId: row.ownerId, queue: row.ownerAreaSlug, pulledBy },
    });
    if (!plan.ok)
      throw fail(plan.code === 'MESMO_RESPONSAVEL' ? 409 : 400, plan.code, plan.message);
    if (plan.ownerId && !(await userExists(plan.ownerId))) {
      throw fail(400, 'RESPONSAVEL_NAO_ENCONTRADO', 'O novo responsável não existe.');
    }
    const names = await repository.userNames(
      [plan.ownerId, row.ownerId, pulledBy, by].filter((x): x is string => Boolean(x)),
    );
    const previous = row.ownerId ?? pulledBy;
    const from = previous
      ? (names.get(previous) ?? 'o responsável anterior')
      : row.ownerAreaSlug
        ? `a fila ${areaLabel(row.ownerAreaSlug)}`
        : 'o responsável anterior';
    const to = plan.ownerId
      ? (names.get(plan.ownerId) ?? 'o novo responsável')
      : `a fila ${areaLabel(plan.queue as string)}`;
    const who = by ? (names.get(by) ?? 'alguém') : 'o sistema';
    await repository.assignProspect({
      id,
      ownerId: plan.ownerId,
      queue: plan.queue,
      comment: `Atribuído de ${from} para ${to} por ${who}.`,
      item: prospectItem(
        {
          id,
          title: row.title,
          categoryLabel: categoryLabel(row.assetClass, row.category),
          stage: row.stage,
        },
        plan.queue,
        { assigneeId: plan.ownerId, note: body.nota ?? null },
      ),
      by,
      now,
    });
  },

  searchInstruments: (term: string) => repository.searchInstruments(term),

  /** O Cadastro criou o instrumento, ou a esteira abriu a operação, a partir do ativo. */
  linkInstrument: (id: string, instrumentId: string) => repository.linkInstrument(id, instrumentId),
  linkOperation: (id: string, operationId: string) => repository.linkOperation(id, operationId),
};
