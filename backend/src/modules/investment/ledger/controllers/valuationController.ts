import type { RequestHandler } from 'express';

import { asOfFromDates } from '@shared/database/bitemporal';
import { dayInSaoPaulo } from '@shared/domain/calendar';

import type { ValuationRow } from '../repositories/valuationRepository';
import type { ValuationBody, ValuationQuery, ValuationSeriesQuery } from '../schemas/ledgerSchemas';
import { valuationService } from '../services/valuationService';

const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

interface StoredLine {
  instrumento_id: string;
  quantidade: number;
  custo: number;
  preco: number | null;
  fonte: string | null;
  data_preco: string | null;
  referencia: string | null;
  dias: number | null;
  antigo: boolean;
  fundo_da_casa: boolean;
  valor: number | null;
}

/** O contrato da cota gerencial (português, snake_case). */
function present(
  row: ValuationRow,
  names?: Map<string, string>,
  changes?: { entries: number; positions: number },
) {
  const lines = (row.lines as unknown as StoredLine[]).map((line) => ({
    ...line,
    instrumento_nome: names?.get(line.instrumento_id) ?? line.instrumento_id,
  }));
  return {
    id: row.id,
    data: row.valuationDate.toISOString().slice(0, 10),
    conhecido_em: row.knownAt.toISOString(),
    calculado_em: row.runAt.toISOString(),
    gatilho: row.trigger,
    selo: row.status,
    pl: num(row.netAssets),
    cota: num(row.quotaValue),
    cotas: num(row.quotas),
    ativos_total: num(row.assets),
    caixa: num(row.cash),
    a_receber: num(row.receivables),
    a_pagar: num(row.payables),
    precos_faltando: row.missingPrices,
    precos_antigos: row.stalePrices,
    oficial: row.officialSource
      ? {
          fonte: row.officialSource,
          carteira_id: row.officialPositionId,
          cota: num(row.officialQuotaValue),
          pl: num(row.officialNetAssets),
          diferenca_pb: num(row.differenceBps),
          diferenca_pl: num(row.netAssetsDifference),
        }
      : null,
    metodo: {
      posicao: row.positionVersion,
      preco: row.pricingVersion,
      politica: row.pricingPolicy,
    },
    lancamentos: row.entryCount,
    desatualizada: changes ? changes.entries + changes.positions > 0 : false,
    mudancas_depois: changes
      ? { lancamentos: changes.entries, carteiras: changes.positions }
      : null,
    ativos: lines.sort((a, b) => a.instrumento_nome.localeCompare(b.instrumento_nome, 'pt-BR')),
  };
}

export const runValuation: RequestHandler<{ classId: string }> = async (req, res, next) => {
  try {
    const body = req.body as ValuationBody;
    const now = new Date();
    const date = body.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, body.conhecido, now);
    await valuationService.run({
      classId: req.params.classId,
      date,
      knownAt: asOf.knownAt,
      trigger: 'sob_demanda',
      userId: req.auth?.userId ?? null,
    });
    const latest = await valuationService.latest(req.params.classId, date);
    res.status(201).json({
      cota_gerencial: latest ? present(latest.row, latest.names, latest.changes) : null,
    });
  } catch (error) {
    next(error);
  }
};

export const getValuation: RequestHandler<{ classId: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as ValuationQuery;
    const date = query.data ?? dayInSaoPaulo(new Date());
    const latest = await valuationService.latest(req.params.classId, date);
    res.json({
      cota_gerencial: latest ? present(latest.row, latest.names, latest.changes) : null,
    });
  } catch (error) {
    next(error);
  }
};

export const listValuations: RequestHandler<{ classId: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as ValuationSeriesQuery;
    const rows = await valuationService.series(req.params.classId, query.limite);
    res.json({
      cotas: rows.map((row) => {
        const full = present(row);
        return {
          id: full.id,
          data: full.data,
          calculado_em: full.calculado_em,
          selo: full.selo,
          pl: full.pl,
          cota: full.cota,
          cota_oficial: full.oficial?.cota ?? null,
          diferenca_pb: full.oficial?.diferenca_pb ?? null,
          precos_antigos: full.precos_antigos,
          precos_faltando: full.precos_faltando,
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};
