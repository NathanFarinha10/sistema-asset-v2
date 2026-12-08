import type { RequestHandler } from 'express';

import { areaLabel, WORK_AREAS } from '@shared/domain/areas';

import { toDay, toNumber } from '../repositories/pipelineRepository';
import type { AssignBody, DocumentBody } from '../schemas/pipelineSchemas';
import type {
  CreateProspectBody,
  MoveProspectBody,
  OpinionBody,
  UpdateProspectBody,
} from '../schemas/prospectSchemas';
import { pipelineService } from '../services/pipelineService';
import { prospectService } from '../services/prospectService';
import {
  ALL_STAGES,
  ASSET_CLASSES,
  categoryLabel,
  CLASS_SPECS,
  classLabel,
  LOST_STAGE,
  OPINION_STAGES,
  OPINION_VERDICTS,
  prospectStageLabel,
  PROSPECT_STAGES,
  WON_STAGE,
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

const verdictLabel = (id: string) => OPINION_VERDICTS.find((v) => v.id === id)?.label ?? id;

/** As classes de ativo (com a ficha de cada uma), as etapas do fluxo e os resultados de parecer. */
export const getClasses = handle((_req, res) => {
  res.json({
    classes: ASSET_CLASSES.map((id) => {
      const spec = CLASS_SPECS[id];
      return {
        id,
        nome: spec.label,
        categorias: spec.categories.map((c) => ({ id: c.id, nome: c.label })),
        contraparte: spec.counterparty,
        codigo: spec.code,
        /** Dos campos gerais, os que a classe usa: indexador, taxa e vencimento. */
        campos_gerais: spec.base,
        /** O que a aprovação exige além da contraparte e do valor. */
        obrigatorios: spec.required,
        campos: spec.fields.map((f) => ({
          chave: f.key,
          nome: f.label,
          tipo: f.type,
          opcoes: f.options?.map((o) => ({ id: o.id, nome: o.label })) ?? null,
        })),
      };
    }),
    etapas: ALL_STAGES.map((s) => ({
      id: s.id,
      nome: s.label,
      coluna: PROSPECT_STAGES.some((p) => p.id === s.id),
      parecer: (OPINION_STAGES as readonly string[]).includes(s.id),
    })),
    sucesso: WON_STAGE,
    perda: LOST_STAGE,
    resultados: OPINION_VERDICTS.map((v) => ({ id: v.id, nome: v.label })),
    /** Para onde se atribui o ativo: a fila de qualquer área. */
    filas_atribuicao: WORK_AREAS.map((a) => ({ id: a.slug, nome: a.label })),
  });
});

/**
 * O quadro único de Novos Ativos: sem `classe`, todas as classes de ativo juntas, nas etapas do
 * fluxo; com `classe`, só as daquela classe.
 */
export const listProspects = handle(async (req, res) => {
  const assetClass = (req.query as unknown as { classe?: string }).classe;
  const { summary, rows, owners, pulled } = await prospectService.list(assetClass);
  res.json({
    resumo: {
      colunas: summary.columns.map((c) => ({
        id: c.column,
        nome: prospectStageLabel(c.column),
        quantidade: c.count,
        valor: c.amount,
      })),
      aprovados: { quantidade: summary.approved.count, valor: summary.approved.amount },
      reprovados: { quantidade: summary.rejected.count, valor: summary.rejected.amount },
      em_analise: summary.openCount,
      valor_em_analise: summary.openAmount,
    },
    ativos: rows.map((r) => {
      const pulledBy = pulled.get(r.id)?.assignee ?? null;
      return {
        id: r.id,
        titulo: r.title,
        classe: r.assetClass,
        classe_nome: classLabel(r.assetClass),
        categoria: r.category,
        categoria_nome: categoryLabel(r.assetClass, r.category),
        contraparte: r.counterpartyName,
        etapa: r.stage,
        etapa_nome: prospectStageLabel(r.stage),
        valor: toNumber(r.amount),
        indexador: r.indexer,
        taxa: toNumber(r.rate),
        vencimento: toDay(r.maturityDate),
        responsavel: r.ownerId ? (owners.get(r.ownerId) ?? null) : (pulledBy?.name ?? null),
        fila: r.ownerAreaSlug && !r.ownerId && !pulledBy ? areaLabel(r.ownerAreaSlug) : null,
        pareceres: {
          registrados: OPINION_STAGES.filter((s) => r.opinions.some((o) => o.stage === s)).length,
          total: OPINION_STAGES.length,
        },
        motivo_reprovacao: r.lostReason,
        na_esteira: r.tradeOperationId !== null,
        atualizado_em: r.updatedAt.toISOString(),
      };
    }),
  });
});

export const getProspect = handle(async (req, res) => {
  const { row, criteria, users, instrument, pulledBy, details, opinions } =
    await prospectService.detail(req.params.id as string);
  const who = (id: string | null) => (id ? (users.get(id) ?? null) : null);
  const current = new Set(opinions.map((o) => o.id));
  const owner = row.ownerId ? { id: row.ownerId, nome: who(row.ownerId) } : null;
  res.json({
    ativo: {
      id: row.id,
      classe: row.assetClass,
      classe_nome: classLabel(row.assetClass),
      titulo: row.title,
      categoria: row.category,
      categoria_nome: categoryLabel(row.assetClass, row.category),
      contraparte: row.counterpartyName,
      contraparte_cnpj: row.counterpartyCnpj,
      codigo: row.code,
      indexador: row.indexer,
      taxa: toNumber(row.rate),
      vencimento: toDay(row.maturityDate),
      valor: toNumber(row.amount),
      ficha: details,
      mesa: row.desk,
      /** Quem responde: o dono do ativo ou, na fila, quem puxou o item (nulo até puxarem). */
      responsavel: owner ?? (pulledBy ? { id: pulledBy.id, nome: pulledBy.name } : null),
      /** A fila de Atividades que recebeu o ativo, se foi atribuído a uma. */
      fila: row.ownerAreaSlug
        ? { id: row.ownerAreaSlug, nome: areaLabel(row.ownerAreaSlug) }
        : null,
      etapa: row.stage,
      etapa_nome: prospectStageLabel(row.stage),
      motivo_reprovacao: row.lostReason,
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
      pareceres: row.opinions.map((o) => ({
        id: o.id,
        etapa: o.stage,
        etapa_nome: prospectStageLabel(o.stage),
        resultado: o.verdict,
        resultado_nome: verdictLabel(o.verdict),
        texto: o.text,
        por: who(o.by),
        em: o.at.toISOString(),
        vigente: current.has(o.id),
      })),
      criterios: criteria.map((c) => ({
        etapa: c.stage,
        itens: c.items.map((i) => ({ id: i.id, nome: i.label, cumprido: i.met })),
      })),
      documentos: row.documents.map((d) => documentOut(d, { users })),
      historico: row.stageEvents.map((e) => ({
        de: e.fromStage,
        de_nome: e.fromStage ? prospectStageLabel(e.fromStage) : null,
        para: e.toStage,
        para_nome: prospectStageLabel(e.toStage),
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

export const addOpinion = handle(async (req, res) => {
  const id = await prospectService.addOpinion(
    req.params.id as string,
    req.body as OpinionBody,
    actor(req),
  );
  res.status(201).json({ id });
});

export const assignProspect = handle(async (req, res) => {
  await prospectService.assign(req.params.id as string, req.body as AssignBody, actor(req));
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
