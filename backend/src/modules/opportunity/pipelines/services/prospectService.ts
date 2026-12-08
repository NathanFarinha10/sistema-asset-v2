import { AppError } from '@shared/errors';

import { toDay, toNumber } from '../repositories/pipelineRepository';
import * as repository from '../repositories/prospectRepository';
import type {
  CreateProspectBody,
  MoveProspectBody,
  UpdateCheckBody,
  UpdateProspectBody,
} from '../schemas/prospectSchemas';
import {
  checklistProgress,
  planProspectMove,
  prospectBoard,
  prospectCriteria,
  TRACK_SPECS,
  trackChecks,
  type ProspectFacts,
  type Track,
} from '../utils/prospectRules';

/**
 * Novos Ativos (pedido do usuário de 17/11/2026): o ativo em análise numa esteira por tipo, com
 * checklist e critérios que bloqueiam. Escrever pede `analisar_novos_ativos` (na rota).
 */

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const fail = (status: number, code: string, message: string) =>
  new AppError(message, status, { code });
const notFound = () => fail(404, 'ATIVO_NAO_ENCONTRADO', 'Ativo em análise não encontrado.');

type Row = NonNullable<Awaited<ReturnType<typeof repository.findProspect>>>;

/** O que o ativo já tem, para os critérios. */
function factsOf(row: Row): ProspectFacts {
  return {
    checks: row.checks,
    documentTypes: row.documents.filter((d) => !d.withdrawnAt).map((d) => d.type),
    category: row.category,
    counterpartyName: row.counterpartyName,
    amount: toNumber(row.amount),
    code: row.code,
    indexer: row.indexer,
    rate: toNumber(row.rate),
    maturityDate: toDay(row.maturityDate),
    recommendation: row.recommendation,
  };
}

function checkCategory(track: Track, category: string | undefined) {
  if (category !== undefined && !TRACK_SPECS[track].categories.some((c) => c.id === category)) {
    throw fail(400, 'CATEGORIA_INVALIDA', 'Esta categoria não é desta esteira.');
  }
}

export const prospectService = {
  async list(track?: Track) {
    const rows = await repository.listProspects(track);
    const summary = prospectBoard(
      rows.map((r) => ({ track: r.track as Track, stage: r.stage, amount: toNumber(r.amount) })),
    );
    const owners = await repository.userNames(rows.flatMap((r) => (r.ownerId ? [r.ownerId] : [])));
    return {
      summary,
      rows: rows.map((r) => ({ ...r, progress: checklistProgress(r.checks) })),
      owners,
    };
  },

  async detail(id: string) {
    const row = await repository.findProspect(id);
    if (!row) throw notFound();
    const track = row.track as Track;
    const facts = factsOf(row);
    const users = await repository.userNames(
      [
        row.ownerId,
        ...row.stageEvents.map((e) => e.by),
        ...row.checks.map((c) => c.doneBy),
        ...row.documents.flatMap((d) => [d.createdBy, d.withdrawnBy]),
      ].filter((x): x is string => !!x),
    );
    const criteria = TRACK_SPECS[track].stages.map((s) => ({
      stage: s.id,
      // A recomendação se digita ao mover: aqui ela conta como ainda não escrita.
      items: prospectCriteria(track, s.id, { ...facts, recommendation: null }).filter(
        (c) => c.id !== 'recomendacao',
      ),
    }));
    const instrument = row.instrumentId ? await repository.instrumentName(row.instrumentId) : null;
    return { row, criteria, users, instrument, progress: checklistProgress(row.checks) };
  },

  async create(body: CreateProspectBody, by: string | null) {
    checkCategory(body.esteira, body.categoria);
    const spec = TRACK_SPECS[body.esteira];
    return repository.createProspect(
      {
        track: body.esteira,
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
        notes: body.observacoes ?? null,
        createdBy: by,
      },
      spec.stages[0].id,
      trackChecks(body.esteira),
    );
  },

  async update(id: string, body: UpdateProspectBody) {
    const row = await repository.findProspect(id);
    if (!row) throw notFound();
    checkCategory(row.track as Track, body.categoria);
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
      ...(body.observacoes !== undefined ? { notes: body.observacoes } : {}),
      ...(body.instrumento_id !== undefined ? { instrumentId: body.instrumento_id } : {}),
    });
  },

  async move(id: string, body: MoveProspectBody, by: string | null, now = new Date()) {
    const row = await repository.findProspect(id);
    if (!row) throw notFound();
    const plan = planProspectMove(
      row.track as Track,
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
      note: body.nota ?? null,
      by,
      now,
    });
  },

  /** Marcar um item do checklist: feito, não se aplica (com o porquê) ou de volta a pendente. */
  async updateCheck(id: string, body: UpdateCheckBody, by: string | null, now = new Date()) {
    const check = await repository.findCheck(id);
    if (!check) throw fail(404, 'ITEM_NAO_ENCONTRADO', 'Item do checklist não encontrado.');
    if (check.prospect.closedAt) {
      throw fail(
        409,
        'ATIVO_ENCERRADO',
        'O ativo está encerrado; reabra-o para mudar o checklist.',
      );
    }
    const note = body.nota?.trim() || null;
    if (body.situacao === 'nao_se_aplica' && !note) {
      throw fail(400, 'MOTIVO_OBRIGATORIO', 'Diga por que o item não se aplica.');
    }
    await repository.updateCheck(id, {
      status: body.situacao,
      note,
      doneBy: body.situacao === 'pendente' ? null : by,
      doneAt: body.situacao === 'pendente' ? null : now,
    });
  },

  searchInstruments: (term: string) => repository.searchInstruments(term),

  /** O Cadastro criou o instrumento, ou a esteira abriu a operação, a partir do ativo. */
  linkInstrument: (id: string, instrumentId: string) => repository.linkInstrument(id, instrumentId),
  linkOperation: (id: string, operationId: string) => repository.linkOperation(id, operationId),
};
