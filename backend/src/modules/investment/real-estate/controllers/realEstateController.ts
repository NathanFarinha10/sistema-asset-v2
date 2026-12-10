import type { RequestHandler } from 'express';

import { asOfFromDates } from '@shared/database/bitemporal';
import { dayInSaoPaulo } from '@shared/domain/calendar';

import type {
  AdvanceProposalBody,
  CreateProposalBody,
  LedgerBody,
  OverviewQuery,
  SaleBody,
} from '../schemas/realEstateSchemas';
import { realEstateService } from '../services/realEstateService';
import { COMMERCIAL_STATES } from '../types/realEstate.types';
import type { Proposal } from '../utils/realEstateFlow';
import { LEDGER_VERSION } from '../utils/realEstateLedger';

const userId = (req: { auth?: { userId?: string } }) => req.auth?.userId ?? null;

const presentProposal = (p: Proposal) => ({
  id: p.id,
  imovel_id: p.instrumentId,
  cliente: p.client,
  corretor: p.broker,
  valor: p.value,
  forma_pagamento: p.paymentMethod,
  entrada: p.down,
  parcelas: p.installments,
  validade: p.validUntil,
  nota: p.note,
  etapa: p.stage,
  criada_em: p.createdOn,
  vencida: p.expired,
  motivo_da_recusa: p.recusedReason,
  historico: p.history.map((h) => ({ etapa: h.stage, em: h.on, nota: h.note })),
});

/** A visão dos imóveis: o que a carteira conta e o estado comercial que os fatos dão. */
export const getOverview: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as OverviewQuery;
    const now = new Date();
    const today = dayInSaoPaulo(now);
    const date = query.data ?? today;
    const asOf = asOfFromDates(date, query.conhecido, now);
    const { view, rows, fundNames } = await realEstateService.overview({
      date,
      knownAt: asOf.knownAt,
      today,
    });
    const byState = Object.fromEntries(COMMERCIAL_STATES.map((s) => [s, 0])) as Record<
      string,
      number
    >;
    for (const { view: commercial } of rows) byState[commercial.state] += 1;
    res.json({
      data: date,
      versao: view.methodVersion,
      resumo: {
        imoveis: view.summary.properties,
        na_carteira: view.summary.inPortfolio,
        fora_da_carteira: view.summary.outOfPortfolio,
        nunca_em_carteira: view.summary.neverInPortfolio,
        sem_matricula: view.summary.withoutRegistration,
        valor: view.summary.value,
        por_estado: byState,
        propostas_abertas: rows.reduce((sum, r) => sum + r.view.openProposals, 0),
      },
      empreendimentos: view.developments.map((d) => ({
        empreendimento: d.development,
        imoveis: d.properties,
        na_carteira: d.inPortfolio,
        valor: d.value,
      })),
      imoveis: rows.map(({ row, view: commercial }) => ({
        id: row.instrumentId,
        nome: row.name,
        empreendimento: row.development,
        torre: row.tower,
        unidade: row.unit,
        matricula: row.registration,
        cartorio: row.registry,
        situacao: row.situation,
        estado: commercial.state,
        propostas_abertas: commercial.openProposals,
        venda: commercial.sale
          ? {
              fato_id: commercial.sale.eventId,
              data: commercial.sale.date,
              preco: commercial.sale.price,
              comprador: commercial.sale.buyer,
            }
          : null,
        motivo_do_bloqueio: commercial.blockedReason,
        fundo_id: row.fundId,
        fundo_nome: row.fundId ? (fundNames.get(row.fundId) ?? null) : null,
        primeira_carteira: row.firstDate,
        valor_inicial: row.firstValue,
        ultima_carteira: row.lastDate,
        valor_atual: row.lastValue,
        variacao: row.valueChange,
        variacao_pct: row.valueChangePct,
      })),
    });
  } catch (error) {
    next(error);
  }
};

/** O imóvel: estado, propostas e linha do tempo de fatos. */
export const getProperty: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await realEstateService.detail(req.params.id);
    res.json({
      imovel: {
        id: d.row.instrumentId,
        nome: d.row.name,
        empreendimento: d.row.development,
        torre: d.row.tower,
        unidade: d.row.unit,
        matricula: d.row.registration,
        cartorio: d.row.registry,
        situacao: d.row.situation,
        estado: d.view.state,
        propostas_abertas: d.view.openProposals,
        motivo_do_bloqueio: d.view.blockedReason,
        venda: d.view.sale
          ? {
              fato_id: d.view.sale.eventId,
              data: d.view.sale.date,
              preco: d.view.sale.price,
              comprador: d.view.sale.buyer,
            }
          : null,
        fundo_nome: d.fundName,
        primeira_carteira: d.row.firstDate,
        valor_inicial: d.row.firstValue,
        ultima_carteira: d.row.lastDate,
        valor_atual: d.row.lastValue,
        variacao_pct: d.row.valueChangePct,
      },
      propostas: d.proposals.map(presentProposal),
      linha_do_tempo: d.timeline.map((t) => ({
        id: t.event.id,
        tipo: t.event.kind,
        rotulo: t.label,
        data: t.event.occurredOn,
        registrado_em: t.event.recordedAt,
        proposta_id: t.event.proposalId,
        detalhes: t.event.data,
        estornado: t.reversed,
        motivo_do_estorno:
          typeof t.reversal?.data.motivo === 'string' ? t.reversal.data.motivo : null,
        registrado_por: t.by,
        aprovado_por: t.approvedBy,
      })),
    });
  } catch (error) {
    next(error);
  }
};

/** As despesas, os custos e as receitas realizados do imóvel, com o fluxo de caixa por mês. */
export const getLedger: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await realEstateService.ledger(req.params.id);
    res.json({
      imovel: { id: req.params.id, nome: d.name },
      versao: LEDGER_VERSION,
      lancamentos: d.entries.map((e) => ({
        id: e.eventId,
        data: e.date,
        tipo: e.kind,
        categoria: e.category,
        descricao: e.description,
        valor: e.amount,
        nota: e.note,
        registrado_em: e.recordedAt,
        registrado_por: e.by,
        estornado: e.reversed,
        motivo_do_estorno: e.reversalReason,
      })),
      fluxo: {
        meses: d.flow.months.map((m) => ({
          mes: m.month,
          receitas: m.receitas,
          despesas: m.despesas,
          custos: m.custos,
          saldo: m.balance,
          acumulado: m.accumulated,
        })),
        total_receitas: d.flow.totalReceitas,
        total_despesas: d.flow.totalDespesas,
        total_custos: d.flow.totalCustos,
        saldo: d.flow.balance,
        saida_media_mensal: d.flow.averageMonthlyOutflow,
        por_categoria: d.flow.byCategory.map((c) => ({
          categoria: c.category,
          tipo: c.kind,
          total: c.total,
        })),
        primeiro_mes: d.flow.first,
        ultimo_mes: d.flow.last,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const postLedger: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const r = await realEstateService.addLedgerEntry(
      req.params.id,
      req.body as LedgerBody,
      userId(req),
    );
    res.status(201).json({ lancamento: { id: r.eventId } });
  } catch (error) {
    next(error);
  }
};

/** O funil: as propostas de todos os imóveis, as em curso primeiro. */
export const listProposals: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as OverviewQuery;
    const now = new Date();
    const today = dayInSaoPaulo(now);
    const date = query.data ?? today;
    const asOf = asOfFromDates(date, query.conhecido, now);
    const items = await realEstateService.proposals({ date, knownAt: asOf.knownAt, today });
    res.json({
      propostas: items.map((i) => ({
        ...presentProposal(i.proposal),
        imovel_nome: i.propertyName,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postProposal: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const r = await realEstateService.createProposal(
      req.params.id,
      req.body as CreateProposalBody,
      userId(req),
    );
    res.status(201).json({ proposta: { id: r.proposalId } });
  } catch (error) {
    next(error);
  }
};

export const postAdvance: RequestHandler<{ proposalId: string }> = async (req, res, next) => {
  try {
    const body = req.body as AdvanceProposalBody;
    const r = await realEstateService.advanceProposal(
      req.params.proposalId,
      body.etapa,
      body.nota,
      userId(req),
    );
    // Aprovar abre pedido (202); as demais etapas se registram na hora (200).
    res
      .status(r.recorded ? 200 : 202)
      .json({ registrado: r.recorded, pedido: r.requestId ? { id: r.requestId } : null });
  } catch (error) {
    next(error);
  }
};

export const postRecuse: RequestHandler<{ proposalId: string }> = async (req, res, next) => {
  try {
    await realEstateService.recuseProposal(
      req.params.proposalId,
      (req.body as { motivo: string }).motivo,
      userId(req),
    );
    res.json({ registrado: true });
  } catch (error) {
    next(error);
  }
};

export const postSale: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const r = await realEstateService.requestSale(req.params.id, req.body as SaleBody, userId(req));
    res.status(202).json({ pedido: { id: r.requestId } });
  } catch (error) {
    next(error);
  }
};

export const postBlock: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await realEstateService.block(
      req.params.id,
      (req.body as { justificativa: string }).justificativa,
      userId(req),
    );
    res.status(201).json({ registrado: true });
  } catch (error) {
    next(error);
  }
};

export const postUnblock: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await realEstateService.unblock(
      req.params.id,
      (req.body as { nota: string | null }).nota,
      userId(req),
    );
    res.status(201).json({ registrado: true });
  } catch (error) {
    next(error);
  }
};

export const postNote: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as { texto: string; data: string | null };
    await realEstateService.addNote(req.params.id, body.texto, body.data, userId(req));
    res.status(201).json({ registrado: true });
  } catch (error) {
    next(error);
  }
};

export const postReverse: RequestHandler<{ eventId: string }> = async (req, res, next) => {
  try {
    const r = await realEstateService.reverse(
      req.params.eventId,
      (req.body as { motivo: string }).motivo,
      userId(req),
    );
    res
      .status(r.recorded ? 201 : 202)
      .json({ registrado: r.recorded, pedido: r.requestId ? { id: r.requestId } : null });
  } catch (error) {
    next(error);
  }
};
