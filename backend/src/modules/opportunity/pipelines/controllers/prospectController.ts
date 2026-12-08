import type { RequestHandler } from 'express';

import { toDay, toNumber } from '../repositories/pipelineRepository';
import type { DocumentBody } from '../schemas/pipelineSchemas';
import type {
  CreateProspectBody,
  MoveProspectBody,
  UpdateCheckBody,
  UpdateProspectBody,
} from '../schemas/prospectSchemas';
import { pipelineService } from '../services/pipelineService';
import { prospectService } from '../services/prospectService';
import {
  PROSPECT_COLUMNS,
  prospectColumn,
  prospectStageLabel,
  TRACK_SPECS,
  TRACKS,
  type Track,
} from '../utils/prospectRules';

import { documentOut, fileOf } from './pipelineController';

type Req = Parameters<RequestHandler>[0];
const actor = (req: Req) => req.auth?.userId ?? null;

const handle =
  (fn: (req: Req, res: Parameters<RequestHandler>[1]) => Promise<void> | void): RequestHandler =>
  async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (error) {
      next(error);
    }
  };

/** As esteiras, com as etapas, as categorias e o que é contraparte e código em cada uma. */
export const getTracks = handle((_req, res) => {
  res.json({
    esteiras: TRACKS.map((id) => {
      const spec = TRACK_SPECS[id];
      return {
        id,
        nome: spec.label,
        categorias: spec.categories.map((c) => ({ id: c.id, nome: c.label })),
        contraparte: spec.counterparty,
        codigo: spec.code,
        etapas: spec.stages.map((s) => ({
          id: s.id,
          nome: s.label,
          itens: s.checks.length,
          coluna: s.column ?? null,
        })),
        sucesso: spec.won,
        perda: spec.lost,
      };
    }),
  });
});

/**
 * O quadro único de Novos Ativos (8/12/2026): sem `esteira`, todos os tipos de ativo juntos, em
 * colunas comuns; com `esteira`, só os daquele tipo. Cada ativo traz o tipo e a coluna.
 */
export const listProspects = handle(async (req, res) => {
  const track = (req.query as unknown as { esteira?: Track }).esteira;
  const { summary, rows, owners } = await prospectService.list(track);
  const categoryLabel = (of: Track, id: string) =>
    TRACK_SPECS[of].categories.find((c) => c.id === id)?.label ?? id;
  res.json({
    resumo: {
      colunas: summary.columns.map((c) => ({
        id: c.column,
        nome: PROSPECT_COLUMNS.find((p) => p.id === c.column)?.label ?? c.column,
        quantidade: c.count,
        valor: c.amount,
      })),
      recomendados: { quantidade: summary.recommended.count, valor: summary.recommended.amount },
      descartados: { quantidade: summary.discarded.count, valor: summary.discarded.amount },
      em_analise: summary.openCount,
      valor_em_analise: summary.openAmount,
    },
    ativos: rows.map((r) => ({
      id: r.id,
      titulo: r.title,
      esteira: r.track as Track,
      esteira_nome: TRACK_SPECS[r.track as Track].label,
      categoria: r.category,
      categoria_nome: categoryLabel(r.track as Track, r.category),
      contraparte: r.counterpartyName,
      etapa: r.stage,
      etapa_nome: prospectStageLabel(r.track as Track, r.stage),
      coluna: prospectColumn(r.track as Track, r.stage),
      valor: toNumber(r.amount),
      indexador: r.indexer,
      taxa: toNumber(r.rate),
      vencimento: toDay(r.maturityDate),
      responsavel: r.ownerId ? (owners.get(r.ownerId) ?? null) : null,
      checklist: { total: r.progress.total, resolvidos: r.progress.resolved, pct: r.progress.pct },
      motivo_descarte: r.lostReason,
      na_esteira: r.tradeOperationId !== null,
      atualizado_em: r.updatedAt.toISOString(),
    })),
  });
});

export const getProspect = handle(async (req, res) => {
  const { row, criteria, users, instrument, progress } = await prospectService.detail(
    req.params.id as string,
  );
  const track = row.track as Track;
  const spec = TRACK_SPECS[track];
  const who = (id: string | null) => (id ? (users.get(id) ?? null) : null);
  res.json({
    ativo: {
      id: row.id,
      esteira: track,
      titulo: row.title,
      categoria: row.category,
      categoria_nome: spec.categories.find((c) => c.id === row.category)?.label ?? row.category,
      contraparte: row.counterpartyName,
      contraparte_cnpj: row.counterpartyCnpj,
      codigo: row.code,
      indexador: row.indexer,
      taxa: toNumber(row.rate),
      vencimento: toDay(row.maturityDate),
      valor: toNumber(row.amount),
      mesa: row.desk,
      responsavel: row.ownerId ? { id: row.ownerId, nome: who(row.ownerId) } : null,
      etapa: row.stage,
      etapa_nome: prospectStageLabel(track, row.stage),
      motivo_descarte: row.lostReason,
      recomendacao: row.recommendation,
      observacoes: row.notes,
      instrumento: row.instrumentId ? { id: row.instrumentId, nome: instrument } : null,
      operacao: row.tradeOperation
        ? {
            id: row.tradeOperation.id,
            situacao: row.tradeOperation.status,
            ativo: row.tradeOperation.assetLabel,
          }
        : null,
      criado_em: row.createdAt.toISOString(),
      fechado_em: row.closedAt?.toISOString() ?? null,
      checklist_resumo: { total: progress.total, resolvidos: progress.resolved, pct: progress.pct },
      checklist: row.checks.map((c) => ({
        id: c.id,
        etapa: c.stage,
        ordem: c.order,
        titulo: c.title,
        situacao: c.status,
        nota: c.note,
        por: who(c.doneBy),
        em: c.doneAt?.toISOString() ?? null,
      })),
      criterios: criteria.map((c) => ({
        etapa: c.stage,
        itens: c.items.map((i) => ({ id: i.id, nome: i.label, cumprido: i.met })),
      })),
      documentos: row.documents.map((d) => documentOut(d, { users })),
      historico: row.stageEvents.map((e) => ({
        de: e.fromStage,
        de_nome: e.fromStage ? prospectStageLabel(track, e.fromStage) : null,
        para: e.toStage,
        para_nome: prospectStageLabel(track, e.toStage),
        nota: e.note,
        por: who(e.by),
        em: e.at.toISOString(),
      })),
    },
  });
});

export const createProspect = handle(async (req, res) => {
  const id = await prospectService.create(req.body as CreateProspectBody, actor(req));
  res.status(201).json({ id });
});

export const updateProspect = handle(async (req, res) => {
  await prospectService.update(req.params.id as string, req.body as UpdateProspectBody);
  res.status(204).end();
});

export const moveProspect = handle(async (req, res) => {
  await prospectService.move(req.params.id as string, req.body as MoveProspectBody, actor(req));
  res.status(204).end();
});

export const updateCheck = handle(async (req, res) => {
  await prospectService.updateCheck(
    req.params.id as string,
    req.body as UpdateCheckBody,
    actor(req),
  );
  res.status(204).end();
});

export const addProspectDocument = handle(async (req, res) => {
  const id = await pipelineService.addDocument(
    { kind: 'ativo', id: req.params.id as string },
    req.body as DocumentBody,
    fileOf(req),
    actor(req),
  );
  res.status(201).json({ id });
});

export const searchInstruments = handle(async (req, res) => {
  const { busca } = req.query as unknown as { busca: string };
  const rows = await prospectService.searchInstruments(busca);
  res.json({
    instrumentos: rows.map((r) => ({ id: r.instrumentId, nome: r.name, categoria: r.category })),
  });
});
