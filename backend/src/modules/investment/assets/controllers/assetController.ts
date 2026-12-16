import type { RequestHandler } from 'express';

import { asOfFromDates } from '@shared/database/bitemporal';
import { dayInSaoPaulo } from '@shared/domain/calendar';

import { getManagerScope } from '../../../../api/middlewares';
import type { InstrumentInfo } from '../repositories/assetRepository';
import type { AssetDetailQuery, AssetExposureQuery, AssetListQuery } from '../schemas/assetSchemas';
import { assetService } from '../services/assetService';
import { POSITION_EVOLUTION_METHOD_VERSION } from '../utils/positionEvolution';
import type { AssetSummary } from '../utils/holdings';

const instrument = (info: InstrumentInfo | null, id: string) => ({
  id,
  nome: info?.name ?? null,
  categoria: info?.category ?? null,
  molde: info?.mold ?? null,
  emissor_cnpj: info?.issuerCnpj ?? null,
});

const summary = (s: AssetSummary | null) =>
  s
    ? {
        valor: s.marketValue,
        quantidade: s.quantity,
        fundos: s.funds,
        classes: s.classes,
        carteira_mais_antiga: s.oldestDate,
        carteira_mais_nova: s.newestDate,
        tem_intra_fundo: s.intraFund,
      }
    : null;

export const listAssets: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as AssetListQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const { items, unmatched } = await assetService.list({
      date,
      knownAt: asOf.knownAt,
      search: query.busca,
      scope: await getManagerScope(req),
    });
    res.json({
      data: date,
      ativos: items.map((item) => ({
        ...instrument(item.instrument, item.summary.instrumentId),
        ...summary(item.summary),
        classe_de_ativo: item.classification.top?.name ?? null,
        subclasse: item.classification.subclass?.name ?? null,
        origem_da_classe: item.classification.source,
      })),
      sem_cadastro: {
        linhas: unmatched.lines,
        valor: unmatched.marketValue,
        carteiras: unmatched.positions,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getAsset: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as AssetDetailQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const detail = await assetService.detail({
      instrumentId: req.params.id,
      date,
      knownAt: asOf.knownAt,
      scope: await getManagerScope(req),
    });
    res.json({
      data: date,
      ativo: {
        ...instrument(detail.instrument, detail.instrument.id),
        resumo: summary(detail.summary),
        classe_de_ativo: detail.classification.top?.name ?? null,
        subclasse: detail.classification.subclass?.name ?? null,
        origem_da_classe: detail.classification.source,
        detentores: detail.holders.map((h) => ({
          fundo_id: h.fundId,
          fundo_nome: h.fundName,
          classe_id: h.classId,
          classe_nome: h.className,
          carteira_id: h.positionId,
          data: h.date,
          fonte: h.source,
          descricao_na_carteira: h.description,
          quantidade: h.quantity,
          pu: h.unitPrice,
          valor: h.marketValue,
          exposicao: h.exposure,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * A evolução da posição do ativo mês a mês (catálogo: `evolucao_da_posicao_do_ativo`): valor,
 * quantidade, PU médio e a variação dividida em efeito de quantidade e de preço.
 */
export const getAssetEvolution: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as AssetDetailQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const points = await assetService.evolution({
      instrumentId: req.params.id,
      date,
      knownAt: asOf.knownAt,
      scope: await getManagerScope(req),
    });
    res.json({
      evolucao: {
        data: date,
        metodo: POSITION_EVOLUTION_METHOD_VERSION,
        pontos: points.map((point) => ({
          data: point.date,
          valor: point.value,
          quantidade: point.quantity,
          pu_medio: point.unitPrice,
          fundos: point.funds,
          variacao: point.change
            ? {
                valor: point.change.value,
                pct: point.change.pct,
                efeito_quantidade: point.change.quantityEffect,
                efeito_preco: point.change.priceEffect,
              }
            : null,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/** A exposição própria de cada classe de ativo (catálogo: `exposicao_por_classe_ativo`), da casa ou\n * dos fundos pedidos em `fundos`. */
export const listAssetClassExposure: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as AssetExposureQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const r = await assetService.byAssetClass({
      date,
      knownAt: asOf.knownAt,
      fundIds: query.fundos,
      scope: await getManagerScope(req),
    });
    res.json({
      exposicao: {
        data: date,
        janela: { de: r.window.from, ate: r.window.to },
        classes_ativo: r.classes.map((c) => ({
          classe_ativo: c.id,
          nome: c.name,
          valor: c.value,
          posicoes: c.positions,
          pct: c.pct,
        })),
        sem_ativo: { linhas: r.unmatched.lines, valor: r.unmatched.marketValue },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * A exposição própria por classe de ativo mês a mês (a casa ou os fundos pedidos em `fundos`),
 * para o gráfico de composição ao longo do tempo.
 */
export const listAssetClassEvolution: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as AssetExposureQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const r = await assetService.classEvolution({
      date,
      knownAt: asOf.knownAt,
      fundIds: query.fundos,
      scope: await getManagerScope(req),
    });
    res.json({
      evolucao: {
        data: date,
        pontos: r.series.map((point) => ({
          data: point.date,
          classes_ativo: point.classes.map((c) => ({
            classe_ativo: c.id,
            nome: c.name,
            valor: c.value,
          })),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};
