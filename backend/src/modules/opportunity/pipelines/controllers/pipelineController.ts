import type { RequestHandler } from 'express';

import { toDay, toNumber } from '../repositories/pipelineRepository';
import type {
  CreateOpportunityBody,
  CreateStructuringBody,
  CreateTargetBody,
  MarkOperationalBody,
  MoveStageBody,
  UpdateActivityBody,
  UpdateOpportunityBody,
  UpdateStructuringBody,
} from '../schemas/pipelineSchemas';
import { pipelineService } from '../services/pipelineService';
import { AREA_LABELS, AREAS, PIPELINES, stageLabel, type Area } from '../utils/pipelineRules';

type Req = Parameters<RequestHandler>[0];
const actor = (req: Req) => req.auth?.userId ?? null;
const areaOf = (req: Req) => (req.query as unknown as { area: Area }).area;

/** Envolve o handler: erro vai para o middleware de erro. */
const handle =
  (fn: (req: Req, res: Parameters<RequestHandler>[1]) => Promise<void> | void): RequestHandler =>
  async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (error) {
      next(error);
    }
  };

export const getOptions = handle(async (_req, res) => {
  const o = await pipelineService.options();
  res.json({
    funis: AREAS.map((area) => ({
      area,
      nome: AREA_LABELS[area],
      etapas: PIPELINES[area].stages.map((s) => ({ id: s.id, nome: s.label })),
      sucesso: PIPELINES[area].won,
      perda: PIPELINES[area].lost,
    })),
    fundos: o.funds.map((f) => ({
      id: f.fundId,
      nome: f.name,
      classes: o.classes
        .filter((c) => c.fundClass.fundId === f.fundId)
        .map((c) => ({ id: c.classId, nome: c.name })),
    })),
    usuarios: o.users.map((u) => ({ id: u.id, nome: u.name })),
  });
});

export const searchPeople = handle(async (req, res) => {
  const { busca } = req.query as unknown as { busca: string };
  const rows = await pipelineService.searchPeople(busca);
  res.json({
    pessoas: rows.map((p) => ({
      id: p.personId,
      nome: p.name,
      tipo: p.person.kind,
      documento: p.person.document,
    })),
  });
});

/* ------------------------------------- oportunidades ------------------------------------- */

export const listOpportunities = handle(async (req, res) => {
  const area = areaOf(req);
  const { rows, summary, names } = await pipelineService.opportunities(area);
  res.json({
    funil: {
      etapas: summary.byStage.map((s) => ({
        id: s.stage,
        nome: stageLabel(area, s.stage),
        quantidade: s.count,
        valor: s.amount,
      })),
      abertas: summary.openCount,
      valor_aberto: summary.openAmount,
      valor_ponderado: summary.weightedAmount,
      abertas_sem_valor: summary.withoutAmount,
    },
    oportunidades: rows.map((r) => ({
      id: r.id,
      titulo: r.title,
      etapa: r.stage,
      etapa_nome: stageLabel(area, r.stage),
      pessoa: r.personId ? { id: r.personId, nome: names.people.get(r.personId) ?? null } : null,
      fundo: r.fundId ? { id: r.fundId, nome: names.funds.get(r.fundId) ?? null } : null,
      produto: r.product,
      valor_esperado: toNumber(r.expectedAmount),
      probabilidade_pct: r.probabilityPct,
      previsao_fechamento: toDay(r.expectedCloseDate),
      responsavel: r.ownerId ? (names.users.get(r.ownerId) ?? null) : null,
      motivo_perda: r.lostReason,
      atualizada_em: r.updatedAt.toISOString(),
    })),
  });
});

export const getOpportunity = handle(async (req, res) => {
  const { row, names } = await pipelineService.opportunity(req.params.id as string);
  const area = row.area as Area;
  res.json({
    oportunidade: {
      id: row.id,
      area: row.area,
      titulo: row.title,
      etapa: row.stage,
      etapa_nome: stageLabel(area, row.stage),
      pessoa: row.personId
        ? { id: row.personId, nome: names.people.get(row.personId) ?? null }
        : null,
      fundo: row.fundId ? { id: row.fundId, nome: names.funds.get(row.fundId) ?? null } : null,
      produto: row.product,
      valor_esperado: toNumber(row.expectedAmount),
      probabilidade_pct: row.probabilityPct,
      previsao_fechamento: toDay(row.expectedCloseDate),
      responsavel: row.ownerId
        ? { id: row.ownerId, nome: names.users.get(row.ownerId) ?? null }
        : null,
      motivo_perda: row.lostReason,
      observacoes: row.notes,
      criada_em: row.createdAt.toISOString(),
      fechada_em: row.closedAt?.toISOString() ?? null,
      estruturacoes: row.structuringFunds.map((s) => ({
        id: s.id,
        nome: s.name,
        situacao: s.status,
      })),
      historico: row.stageEvents.map((e) => ({
        de: e.fromStage,
        de_nome: e.fromStage ? stageLabel(area, e.fromStage) : null,
        para: e.toStage,
        para_nome: stageLabel(area, e.toStage),
        nota: e.note,
        por: e.by ? (names.users.get(e.by) ?? null) : null,
        em: e.at.toISOString(),
      })),
    },
  });
});

export const createOpportunity = handle(async (req, res) => {
  const id = await pipelineService.createOpportunity(req.body as CreateOpportunityBody, actor(req));
  res.status(201).json({ id });
});

export const updateOpportunity = handle(async (req, res) => {
  await pipelineService.updateOpportunity(
    req.params.id as string,
    req.body as UpdateOpportunityBody,
  );
  res.status(204).end();
});

export const moveOpportunity = handle(async (req, res) => {
  await pipelineService.moveOpportunity(
    req.params.id as string,
    req.body as MoveStageBody,
    actor(req),
  );
  res.status(204).end();
});

/* ------------------------------------- estruturação ------------------------------------- */

export const listStructuring = handle(async (req, res) => {
  const { rows, names } = await pipelineService.structuringList(areaOf(req));
  res.json({
    fundos: rows.map((r) => ({
      id: r.id,
      nome: r.name,
      tipo: r.fundType,
      situacao: r.status,
      montante_alvo: toNumber(r.targetAmount),
      responsavel: r.ownerId ? (names.users.get(r.ownerId) ?? null) : null,
      fundo_cadastro: r.fundId ? { id: r.fundId, nome: names.funds.get(r.fundId) ?? null } : null,
      progresso: {
        total: r.progress.total,
        concluidas: r.progress.done,
        pct: r.progress.pct,
        fase_atual: r.progress.currentPhase,
      },
      criado_em: r.createdAt.toISOString(),
    })),
  });
});

export const getStructuring = handle(async (req, res) => {
  const { row, progress, names } = await pipelineService.structuring(req.params.id as string);
  const who = (id: string | null) => (id ? (names.users.get(id) ?? null) : null);
  res.json({
    estruturacao: {
      id: row.id,
      area: row.area,
      nome: row.name,
      tipo: row.fundType,
      situacao: row.status,
      montante_alvo: toNumber(row.targetAmount),
      responsavel: row.ownerId ? { id: row.ownerId, nome: who(row.ownerId) } : null,
      oportunidade_id: row.opportunityId,
      fundo_cadastro: row.fundId
        ? { id: row.fundId, nome: names.funds.get(row.fundId) ?? null }
        : null,
      progresso: {
        total: progress.total,
        concluidas: progress.done,
        pct: progress.pct,
        fase_atual: progress.currentPhase,
      },
      atividades: row.activities.map((a) => ({
        id: a.id,
        fase_ordem: a.phaseOrder,
        fase: a.phase,
        etapa_ordem: a.stageOrder,
        etapa: a.stage,
        ordem: a.order,
        titulo: a.title,
        situacao: a.status,
        responsavel: a.ownerId ? { id: a.ownerId, nome: who(a.ownerId) } : null,
        prazo: toDay(a.dueDate),
        concluida_em: a.completedAt?.toISOString() ?? null,
        concluida_por: who(a.completedBy),
      })),
    },
  });
});

export const createStructuring = handle(async (req, res) => {
  const id = await pipelineService.createStructuring(req.body as CreateStructuringBody, actor(req));
  res.status(201).json({ id });
});

export const updateStructuring = handle(async (req, res) => {
  await pipelineService.updateStructuring(
    req.params.id as string,
    req.body as UpdateStructuringBody,
  );
  res.status(204).end();
});

export const updateActivity = handle(async (req, res) => {
  await pipelineService.updateActivity(
    req.params.id as string,
    req.body as UpdateActivityBody,
    actor(req),
  );
  res.status(204).end();
});

/* ----------------------------------- operacionalizados ----------------------------------- */

export const listOperational = handle(async (req, res) => {
  const { items, names, totals } = await pipelineService.operational(areaOf(req));
  res.json({
    pl_total: totals.total,
    sem_carteira: totals.withoutPortfolio,
    fundos: items.map((i) => ({
      id: i.id,
      fundo_id: i.fundId,
      fundo: names.funds.get(i.fundId) ?? null,
      pl: i.pl?.netAssets ?? null,
      data_carteira: i.pl?.date ?? null,
      observacoes: i.notes,
      marcado_por: i.markedBy ? (names.users.get(i.markedBy) ?? null) : null,
      marcado_em: i.markedAt.toISOString(),
      meta: i.target
        ? {
            id: i.target.id,
            valor: i.target.amount,
            prazo: toDay(i.target.dueDate),
            cobertura: i.target.pct,
            falta: i.target.gap,
          }
        : null,
    })),
  });
});

export const markOperational = handle(async (req, res) => {
  const id = await pipelineService.markOperational(req.body as MarkOperationalBody, actor(req));
  res.status(201).json({ id });
});

export const unmarkOperational = handle(async (req, res) => {
  await pipelineService.unmarkOperational(req.params.id as string, actor(req));
  res.status(204).end();
});

/* ----------------------------------------- metas ----------------------------------------- */

export const listTargets = handle(async (_req, res) => {
  const { items, names } = await pipelineService.targets();
  res.json({
    metas: items.map((t) => ({
      id: t.id,
      fundo_id: t.fundId,
      fundo: names.funds.get(t.fundId) ?? null,
      classe: t.classId ? { id: t.classId, nome: names.classes.get(t.classId) ?? null } : null,
      meta: t.target,
      pl_atual: t.netAssets,
      data_carteira: t.plDate,
      cobertura: t.pct,
      falta: t.gap,
      prazo: toDay(t.dueDate),
      observacoes: t.notes,
    })),
  });
});

export const createTarget = handle(async (req, res) => {
  const id = await pipelineService.createTarget(req.body as CreateTargetBody, actor(req));
  res.status(201).json({ id });
});

export const endTarget = handle(async (req, res) => {
  await pipelineService.endTarget(req.params.id as string, actor(req));
  res.status(204).end();
});
