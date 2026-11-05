import type { RequestHandler } from 'express';

import { asOfFromDates } from '@shared/database/bitemporal';
import { dayInSaoPaulo } from '@shared/domain/calendar';

import type { FundDetailQuery, FundOverviewQuery } from '../schemas/fundOverviewSchemas';
import { fundOverviewService } from '../services/fundOverviewService';
import type { ClassPosition } from '../utils/fundSummary';

type Overview = Awaited<ReturnType<typeof fundOverviewService.list>>[number];

const position = (p: ClassPosition | null) =>
  p
    ? {
        carteira_id: p.positionId,
        data: p.date,
        fonte: p.source,
        reconstrucao: p.reconstruction,
        pl: p.netAssets,
        cota: p.quotaValue,
        cotas: p.quotaCount,
        concilia: p.reconciled,
      }
    : null;

/** O contrato do fundo na Operação (português, snake_case). */
const present = (fund: Overview) => ({
  id: fund.id,
  cnpj: fund.cnpj,
  nome: fund.name,
  gestora: fund.managerName,
  administrador: fund.administratorName,
  pl: fund.total.netAssets,
  data_pl: fund.total.date,
  pl_ausente: fund.total.gap,
  classes: fund.classes.map((c) => ({
    id: c.id,
    nome: c.name,
    tipo: c.kind,
    encerrada: c.closed,
    ultima_carteira: position(c.latest),
    dias_desde: c.daysBehind,
    ultima_oficial: position(c.official),
    livro: c.book
      ? {
          corte: c.book.cutoffDate,
          cota_gerencial: c.book.valuation
            ? {
                data: c.book.valuation.date,
                cota: c.book.valuation.quotaValue,
                pl: c.book.valuation.netAssets,
                selo: c.book.valuation.status,
              }
            : null,
        }
      : null,
  })),
});

export const listFundOverview: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as FundOverviewQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const funds = await fundOverviewService.list({ date, asOf, search: query.busca });
    res.json({ data: date, fundos: funds.map(present) });
  } catch (error) {
    next(error);
  }
};

export const getFundOverview: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as FundDetailQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const { fund, history } = await fundOverviewService.detail({
      fundId: req.params.id,
      date,
      asOf,
      history: query.historico,
    });
    const base = present(fund);
    res.json({
      data: date,
      fundo: {
        ...base,
        classes: base.classes.map((c) => ({
          ...c,
          historico: (history.get(c.id) ?? []).map(position),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};
