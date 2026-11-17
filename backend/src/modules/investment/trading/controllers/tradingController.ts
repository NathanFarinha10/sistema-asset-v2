import type { RequestHandler } from 'express';

import { areaLabel } from '@shared/domain/areas';
import { dayInSaoPaulo, isOverdue } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';
import { domainEvents } from '@shared/events/domainEvents';

import { prospectOperationSource } from '../repositories/prospectDraftRepository';
import type { OperationRow } from '../repositories/tradingRepository';
import { operationDraftFromProspect } from '../utils/prospectDraft';

/** A operação pré-preenchida a partir de um ativo recomendado em Novos Ativos. */
export const getProspectDraft: RequestHandler = async (req, res, next) => {
  try {
    const { ativo } = req.query as unknown as { ativo: string };
    const source = await prospectOperationSource(ativo);
    if (!source) {
      throw new AppError('Ativo em análise não encontrado.', 404, { code: 'ATIVO_NAO_ENCONTRADO' });
    }
    const draft = operationDraftFromProspect(source);
    if (!draft.ok) throw new AppError(draft.message, 409, { code: draft.code });
    const d = draft.draft;
    res.json({
      ativo_em_analise_id: source.id,
      instrumento: d.instrumentId ? { id: d.instrumentId, nome: d.assetLabel } : null,
      ativo: d.assetLabel,
      categoria: source.category,
      segmento: d.segment,
      credito_privado: d.privateCredit,
      emissor: d.issuer,
      indexador: d.indexer,
      valor: d.amount,
      taxa: d.rate,
      vencimento: d.maturity,
      tese: d.thesis,
    });
  } catch (error) {
    next(error);
  }
};
import type {
  AnalysisBody,
  ApprovalBody,
  CancelBody,
  CheckBody,
  LimitBody,
  ListOperationsQuery,
  NewOperationBody,
  OrderBody,
  PretradeBody,
  PreviewQuery,
} from '../schemas/tradingSchemas';
import { tradingService } from '../services/tradingService';
import {
  OPERATION_STATUS_LABELS,
  RESULT_LABELS,
  SEGMENT_LABELS,
  SIDE_LABELS,
  STAGE_LABELS,
  type OperationSituation,
  type OperationStatus,
  type Result,
  type Segment,
  type Side,
  type Stage,
} from '../types/trading.types';
import { normalizeImpact } from '../utils/pretrade';

const iso = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);
const num = (value: { toString(): string } | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value.toString());

/** Dias corridos entre a data-base e hoje: a carteira velha é avisada (armadilha 9). */
const ageInDays = (from: string | null, today: string): number | null =>
  from
    ? Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
    : null;

type OpenTask = NonNullable<Awaited<ReturnType<typeof tradingService.detail>>['task']>;

const taskOut = (task: OpenTask | null, now: Date) =>
  task
    ? {
        id: task.id,
        etapa: task.kind,
        area: task.areaSlug,
        area_nome: task.areaSlug ? areaLabel(task.areaSlug) : null,
        responsavel: task.assignee ? { id: task.assignee.id, nome: task.assignee.name } : null,
        prazo: iso(task.dueDate),
        atrasada: isOverdue(iso(task.dueDate), now),
      }
    : null;

const situationOut = (situation: OperationSituation) => ({
  etapa_atual: situation.currentStage,
  etapa_atual_nome: situation.currentStage ? STAGE_LABELS[situation.currentStage] : null,
  aprovada_em: situation.approvedOn,
  ressalvas: situation.caveats,
  etapas: situation.stages.map((s) => ({
    etapa: s.stage,
    nome: STAGE_LABELS[s.stage],
    exigida: s.required,
    feita: s.done,
    resultado: s.record?.result ?? null,
    resultado_nome: s.record ? RESULT_LABELS[s.stage][s.record.result] : null,
  })),
});

const summaryOut = (row: OperationRow, fundName: string, className: string | null) => ({
  id: row.id,
  fundo_id: row.fundId,
  fundo_nome: fundName,
  classe_id: row.classId,
  classe_nome: className,
  lado: row.side,
  lado_nome: SIDE_LABELS[row.side as Side],
  segmento: row.segment,
  segmento_nome: SEGMENT_LABELS[row.segment as Segment] ?? row.segment,
  credito_privado: row.privateCredit,
  instrumento_id: row.instrumentId,
  ativo: row.assetLabel,
  emissor: row.issuerLabel,
  valor: Number(row.amount.toString()),
  situacao: row.status,
  situacao_nome: OPERATION_STATUS_LABELS[row.status as OperationStatus],
  alcada: {
    data_base: iso(row.baseDate),
    pl: num(row.baseNetAssets),
    limite_pct: Number(row.approvalLimitPct.toString()),
    limite_padrao: row.approvalLimitId === null,
    pct_pl: num(row.pctOfNetAssets),
    exige_comite: row.requiresCommittee,
  },
  solicitada_em: row.requestedAt.toISOString(),
  encerrada_em: row.closedAt?.toISOString() ?? null,
});

export const listClasses: RequestHandler = async (_req, res, next) => {
  try {
    const rows = await tradingService.classes();
    res.json({
      classes: rows.map((r) => ({
        classe_id: r.classId,
        classe_nome: r.className,
        fundo_id: r.fundId,
        fundo_cnpj: r.fundCnpj,
        fundo_nome: r.fundName,
        data_base: r.baseDate,
        pl: r.netAssets,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getPreview: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as PreviewQuery;
    const now = new Date();
    const p = await tradingService.preview(query.classe_id, query.valor ?? null, now);
    res.json({
      previa: {
        fundo_nome: p.info.fundName,
        classe_nome: p.info.className,
        data_base: p.base?.date ?? null,
        idade_da_carteira_dias: ageInDays(p.base?.date ?? null, p.today),
        fonte: p.base?.source ?? null,
        pl: p.base?.netAssets ?? null,
        limite_pct: p.limit.pct,
        limite_padrao: p.limit.id === null,
        pct_pl: p.committee?.pct ?? null,
        exige_comite: p.committee?.required ?? null,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const listOperations: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListOperationsQuery;
    const now = new Date();
    const rows = await tradingService.list({ status: query.situacao, fundId: query.fundo_id });
    res.json({
      operacoes: rows.map((r) => ({
        ...summaryOut(r.row, r.fundName, null),
        solicitada_por: r.requestedByName,
        ...situationOut(r.situation),
        atividade: taskOut(r.task, now),
      })),
      hoje: dayInSaoPaulo(now),
    });
  } catch (error) {
    next(error);
  }
};

export const getOperation: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const now = new Date();
    const d = await tradingService.detail(req.params.id);
    const { row } = d;
    const name = (id: string | null) => (id ? (d.users.get(id) ?? null) : null);
    res.json({
      operacao: {
        ...summaryOut(row, d.info?.fundName ?? row.fundId, d.info?.className ?? null),
        instrumento_nome: row.instrumentId ? (d.instruments.get(row.instrumentId) ?? null) : null,
        indexador: row.indexer,
        quantidade: num(row.quantity),
        preco: num(row.unitPrice),
        taxa: num(row.rate),
        vencimento: iso(row.maturity),
        tese: row.thesis,
        idade_da_carteira_dias: ageInDays(iso(row.baseDate), iso(row.requestedAt) ?? ''),
        ...situationOut(d.situation),
        atividade: taskOut(d.task, now),
        item_ata: row.committeeItem
          ? {
              id: row.committeeItem.id,
              ata_id: row.committeeItem.minute.id,
              ata_titulo: row.committeeItem.minute.title,
              ata_versao: row.committeeItem.minute.version,
              data_reuniao: iso(row.committeeItem.minute.meetingDate),
              ativo: row.committeeItem.assetLabel,
              valor_maximo: Number(row.committeeItem.maxAmount.toString()),
            }
          : null,
        trilha: row.events.map((e) => ({
          id: e.id,
          tipo: e.kind,
          tipo_nome: e.kind === 'cancelamento' ? 'Cancelamento' : STAGE_LABELS[e.kind as Stage],
          resultado: e.result,
          resultado_nome:
            e.result && e.kind !== 'cancelamento'
              ? RESULT_LABELS[e.kind as Stage][e.result as Result]
              : null,
          parecer: e.note,
          aprovada_em: iso(e.approvedOn),
          item_ata_id: e.committeeItemId,
          impacto: normalizeImpact(e.impact),
          ordem: e.orderDate
            ? {
                data: iso(e.orderDate),
                quantidade: num(e.orderQuantity),
                preco: num(e.orderPrice),
                contraparte: e.counterparty,
              }
            : null,
          boletas: e.bookings.map((b) => ({
            lancamento_id: b.ledgerEntry.id,
            data_operacao: iso(b.ledgerEntry.tradeDate),
            descricao: b.ledgerEntry.description,
            estornada: !!b.ledgerEntry.reversedBy,
            quantidade: num(b.ledgerEntry.legs.find((l) => l.account === 'ativo')?.quantity),
            valor: Math.abs(
              num(b.ledgerEntry.legs.find((l) => l.account === 'ativo')?.amount) ?? 0,
            ),
          })),
          situacao_depois: e.statusAfter,
          registrado_por: name(e.recordedBy),
          registrado_em: e.recordedAt.toISOString(),
        })),
        itens_disponiveis: d.items.map((i) => ({
          id: i.id,
          ata_id: i.minute.id,
          ata_titulo: i.minute.title,
          ata_versao: i.minute.version,
          data_reuniao: iso(i.minute.meetingDate),
          ativo: i.assetLabel,
          instrumento_id: i.instrumentId,
          valor_maximo: Number(i.maxAmount.toString()),
        })),
        boletas_candidatas: d.candidates.map((c) => {
          const leg = c.legs.find((l) => l.account === 'ativo');
          return {
            lancamento_id: c.id,
            data_operacao: iso(c.tradeDate),
            descricao: c.description,
            instrumento_nome: leg?.instrumentId
              ? (d.instruments.get(leg.instrumentId) ?? null)
              : null,
            quantidade: num(leg?.quantity),
            valor: Math.abs(num(leg?.amount) ?? 0),
          };
        }),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createOperation: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as NewOperationBody;
    const id = await tradingService.create(
      {
        classId: body.classe_id,
        instrumentId: body.instrumento_id,
        side: body.lado,
        segment: body.segmento,
        privateCredit: body.lado === 'compra' && body.credito_privado,
        assetLabel: body.ativo,
        issuerLabel: body.emissor,
        indexer: body.indexador,
        amount: body.valor,
        quantity: body.quantidade,
        unitPrice: body.preco,
        rate: body.taxa,
        maturity: body.vencimento,
        thesis: body.tese,
      },
      req.auth?.userId ?? null,
      new Date(),
    );
    if (body.ativo_em_analise_id) {
      await domainEvents.emit('esteira.operacao_aberta_do_ativo', {
        operationId: id,
        prospectId: body.ativo_em_analise_id,
      });
    }
    res.status(201).json({ operacao: { id } });
  } catch (error) {
    next(error);
  }
};

const recorded = (result: { eventId: string; status: string; result: string }) => ({
  registro: { id: result.eventId, situacao: result.status, resultado: result.result },
});

export const postAnalysis: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as AnalysisBody;
    const r = await tradingService.record(
      req.params.id,
      'analise',
      { result: body.resultado, note: body.parecer },
      req.auth?.userId ?? null,
      new Date(),
    );
    res.status(201).json(recorded(r));
  } catch (error) {
    next(error);
  }
};

export const postPretrade: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as PretradeBody;
    const r = await tradingService.record(
      req.params.id,
      'pretrade',
      { result: 'positivo', note: body.parecer },
      req.auth?.userId ?? null,
      new Date(),
    );
    res.status(201).json(recorded(r));
  } catch (error) {
    next(error);
  }
};

export const postApproval: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as ApprovalBody;
    const r = await tradingService.record(
      req.params.id,
      'aprovacao',
      { result: body.resultado, note: body.parecer, committeeItemId: body.item_ata_id },
      req.auth?.userId ?? null,
      new Date(),
    );
    res.status(201).json(recorded(r));
  } catch (error) {
    next(error);
  }
};

export const postOrder: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as OrderBody;
    const r = await tradingService.record(
      req.params.id,
      'ordem',
      {
        result: body.resultado,
        note: body.parecer,
        orderDate: body.data,
        orderQuantity: body.quantidade,
        orderPrice: body.preco,
        counterparty: body.contraparte,
      },
      req.auth?.userId ?? null,
      new Date(),
    );
    res.status(201).json(recorded(r));
  } catch (error) {
    next(error);
  }
};

export const postCheck: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as CheckBody;
    const r = await tradingService.record(
      req.params.id,
      'conferencia',
      { result: body.resultado, note: body.parecer, ledgerEntryIds: body.lancamentos },
      req.auth?.userId ?? null,
      new Date(),
    );
    res.status(201).json(recorded(r));
  } catch (error) {
    next(error);
  }
};

export const postCancel: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as CancelBody;
    const r = await tradingService.cancel(
      req.params.id,
      body.motivo,
      req.auth?.userId ?? null,
      new Date(),
    );
    res.status(201).json({ registro: { id: r.eventId, situacao: 'cancelada' } });
  } catch (error) {
    next(error);
  }
};

export const listLimits: RequestHandler = async (_req, res, next) => {
  try {
    const { rows, names, users } = await tradingService.limits();
    res.json({
      padrao_pct: 5,
      alcadas: rows.map((r) => ({
        id: r.id,
        fundo_id: r.fundId,
        fundo_nome: names.get(r.fundId) ?? r.fundId,
        limite_pct: Number(r.limitPct.toString()),
        inicio: iso(r.validFrom),
        motivo: r.reason,
        registrado_por: r.recordedBy ? (users.get(r.recordedBy) ?? null) : null,
        registrado_em: r.recordedAt.toISOString(),
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postLimit: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as LimitBody;
    const row = await tradingService.setLimit(
      {
        fundId: body.fundo_id,
        limitPct: body.limite_pct,
        validFrom: body.inicio,
        reason: body.motivo,
      },
      req.auth?.userId ?? null,
    );
    res.status(201).json({ alcada: { id: row.id } });
  } catch (error) {
    next(error);
  }
};
