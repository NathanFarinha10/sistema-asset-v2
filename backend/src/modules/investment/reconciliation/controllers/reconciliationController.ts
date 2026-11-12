import type { RequestHandler } from 'express';

import { metric } from '@shared/domain/metrics';

import type {
  CauseBody,
  InvestigationQuery,
  JustifyBody,
  ListBreaksQuery,
  RunBody,
  TicketBody,
} from '../schemas/reconciliationSchemas';
import { reconciliationService } from '../services/reconciliationService';
import {
  BREAK_CAUSE_LABELS,
  BREAK_CAUSES,
  BREAK_KIND_LABELS,
  RECONCILIATION_METHOD_VERSION,
  RECONCILIATION_POLICY,
  type BreakCause,
  type BreakKind,
} from '../utils/policy';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);
const num = (value: { toString(): string } | null) =>
  value === null ? null : Number(value.toString());

type BreakRow = Awaited<ReturnType<typeof reconciliationService.breaks>>['rows'][number];

const breakOut = (
  b: BreakRow,
  label: { fundName: string; className: string } | null | undefined,
  pendingRequestId: string | null,
) => ({
  id: b.id,
  fundo_id: b.fundId,
  fundo: label?.fundName ?? null,
  classe_id: b.classId,
  classe: label?.className ?? null,
  tipo: b.kind,
  tipo_nome: BREAK_KIND_LABELS[b.kind as BreakKind] ?? b.kind,
  rotulo: b.label,
  instrumento_id: b.instrumentId,
  unidade: b.unit,
  livro: num(b.book),
  administrador: num(b.administrator),
  diferenca: num(b.difference),
  em_reais: num(b.financialImpact),
  desde: day(b.firstDate),
  ate: day(b.lastDate),
  ocorrencias: b.occurrences,
  situacao: b.status,
  causa: b.cause,
  causa_nome: b.cause ? (BREAK_CAUSE_LABELS[b.cause as BreakCause] ?? b.cause) : null,
  observacao_da_causa: b.causeNote,
  pedido_de_justificativa_id: pendingRequestId,
  aberta_em: b.openedAt.toISOString(),
  fechada_em: b.closedAt?.toISOString() ?? null,
});

/** As classes, com o livro, a última carteira, a última execução e as quebras de cada uma. */
export const getOverview: RequestHandler = async (_req, res, next) => {
  try {
    const rows = await reconciliationService.overview();
    res.json({
      reconciliacao: {
        versao: RECONCILIATION_METHOD_VERSION,
        politica: {
          quantidade_relativa: RECONCILIATION_POLICY.quantityRelative,
          preco_relativo: RECONCILIATION_POLICY.priceRelative,
          valor_piso: RECONCILIATION_POLICY.amountFloor,
          valor_relativo: RECONCILIATION_POLICY.amountRelative,
          cota_pb: RECONCILIATION_POLICY.quotaBps,
        },
        causas: BREAK_CAUSES.map((id) => ({ id, nome: BREAK_CAUSE_LABELS[id] })),
        metricas: ['quebras_abertas', 'pl_nao_explicado_por_preco'].map((id) => {
          const m = metric(id);
          return { id: m.id, nome: m.name, definicao: m.definition, selo: m.seal };
        }),
        classes: rows.map((c) => ({
          classe_id: c.classId,
          classe: c.className,
          fundo_id: c.fundId,
          fundo: c.fundName,
          livro_desde: c.cutoffDate,
          ultima_carteira: c.lastPortfolioDate,
          carteiras: c.portfolios,
          ultima_execucao: c.lastRun
            ? {
                data: day(c.lastRun.date),
                em: c.lastRun.runAt.toISOString(),
                quebras: c.lastRun.breaks,
              }
            : null,
          abertas: c.open,
          justificadas: c.justified,
          resolvidas: c.resolved,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const postRun: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as RunBody;
    const r = await reconciliationService.run(b.classe_id, b.data, actor(req));
    res.status(201).json({
      execucao_id: r.runId,
      quebras: r.computed,
      novas: r.opened,
      mantidas: r.updated,
      resolvidas: r.resolved,
      ja_justificadas: r.alreadyJustified,
    });
  } catch (error) {
    next(error);
  }
};

export const postSyncFiles: RequestHandler = async (req, res, next) => {
  try {
    const r = await reconciliationService.syncFileBreaks(actor(req));
    res.json({
      classes: r.classes,
      carteiras: r.portfolios,
      novas: r.opened,
      mantidas: r.updated,
    });
  } catch (error) {
    next(error);
  }
};

export const listBreaks: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as ListBreaksQuery;
    const r = await reconciliationService.breaks({
      status: q.situacao,
      classId: q.classe_id,
      fundId: q.fundo_id,
    });
    const labels = new Map(r.classes.map((c) => [c.classId, c]));
    res.json({
      quebras: r.rows.map((b) =>
        breakOut(b, labels.get(b.classId), r.pending.get(`quebra:${b.id}`) ?? null),
      ),
    });
  } catch (error) {
    next(error);
  }
};

export const getBreak: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await reconciliationService.detail(req.params.id);
    res.json({
      quebra: {
        ...breakOut(d.row, d.label, d.pendingRequestId),
        instrumento: d.instrumentName,
        detalhes: d.row.details,
        apontada_por: d.row.causeBy ? (d.people.get(d.row.causeBy) ?? null) : null,
        fechada_por: d.row.closedBy ? (d.people.get(d.row.closedBy) ?? null) : null,
        nota_do_fechamento: d.row.closeNote,
        historico: d.row.events.map((e) => ({
          tipo: e.kind,
          nota: e.note,
          dados: e.data,
          por: e.actorId ? (d.people.get(e.actorId) ?? null) : null,
          em: e.at.toISOString(),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const postCause: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as CauseBody;
    await reconciliationService.setCause(req.params.id, b.causa, b.observacao, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const postTicket: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as TicketBody;
    await reconciliationService.addTicket(req.params.id, b.referencia, b.texto, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const postJustify: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as JustifyBody;
    const r = await reconciliationService.requestJustification(
      req.params.id,
      b.causa,
      b.motivo,
      actor(req),
    );
    res.status(202).json({ pedido_id: r.requestId });
  } catch (error) {
    next(error);
  }
};

/** A carteira do administrador de um dia contra a anterior que existe. */
export const getInvestigation: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as InvestigationQuery;
    const i = await reconciliationService.investigation(q.classe_id, q.data ?? null);
    const side = (p: NonNullable<typeof i.previous>) => ({
      data: p.date,
      fonte: p.source,
      fecha_consigo: p.reconciled,
      pl: p.netAssets,
      cota: p.quotaValue,
      cotas: p.quotaCount,
      a_receber: p.receivables,
      a_pagar: p.payables,
    });
    res.json({
      investigacao: {
        classe_id: i.label.classId,
        classe: i.label.className,
        fundo: i.label.fundName,
        datas: i.dates,
        atual: side(i.current),
        anterior: i.previous ? side(i.previous) : null,
        dias_uteis_entre: 'businessDaysApart' in i ? i.businessDaysApart : null,
        ponte:
          'totals' in i && i.totals
            ? {
                variacao_do_pl: i.totals.netAssetsChange,
                variacao_das_linhas: i.totals.linesChange,
                efeito_quantidade: i.totals.quantityEffect,
                efeito_preco: i.totals.priceEffect,
                variacao_a_receber: i.totals.receivablesChange,
                variacao_a_pagar: i.totals.payablesChange,
                residuo: i.totals.residual,
                fluxo_de_cotistas: i.totals.quotaFlow,
                nao_explicado_por_preco: i.totals.unexplained,
                nao_explicado_pct: i.totals.unexplainedRelative * 100,
              }
            : null,
        linhas:
          'rows' in i && i.rows
            ? i.rows.map((r) => ({
                chave: r.key,
                instrumento_id: r.instrumentId,
                nome: r.label,
                no_arquivo: r.fileLabel,
                emissor_cnpj: r.issuerCnpj,
                bloco: r.block,
                mudanca: r.change,
                lotes: r.lots,
                quantidade_anterior: r.previousQuantity,
                quantidade: r.currentQuantity,
                preco_anterior: r.previousPrice,
                preco: r.currentPrice,
                valor_anterior: r.previousValue,
                valor: r.currentValue,
                variacao: r.valueChange,
                efeito_quantidade: r.quantityEffect,
                efeito_preco: r.priceEffect,
              }))
            : [],
        provisoes:
          'provisions' in i && i.provisions
            ? i.provisions.map((p) => ({
                codigo: p.code,
                sentido: p.direction,
                anterior: p.previous,
                atual: p.current,
                variacao: p.change,
              }))
            : [],
        sugestoes:
          'suggestions' in i && i.suggestions
            ? i.suggestions.map((s) => ({ tipo: s.kind, chave: s.key, texto: s.text }))
            : [],
      },
    });
  } catch (error) {
    next(error);
  }
};
