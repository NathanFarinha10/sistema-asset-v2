import type { RequestHandler } from 'express';

import { asOfFromDates } from '@shared/database/bitemporal';
import { dayInSaoPaulo } from '@shared/domain/calendar';

import type { InstrumentInfo } from '../repositories/assetRepository';
import type { AssetDetailQuery, AssetListQuery } from '../schemas/assetSchemas';
import { assetService } from '../services/assetService';
import type { AssetSummary } from '../utils/holdings';

const instrument = (info: InstrumentInfo | null, id: string) => ({
  id,
  nome: info?.name ?? null,
  categoria: info?.category ?? null,
  molde: info?.mold ?? null,
  mesa: info?.desk ?? null,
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
      desk: query.mesa,
      search: query.busca,
    });
    res.json({
      data: date,
      ativos: items.map((item) => ({
        ...instrument(item.instrument, item.summary.instrumentId),
        ...summary(item.summary),
        classe_de_ativo: item.classification.assetClass,
        subclasse: item.classification.subclass,
        origem_da_classe: item.classification.source,
        mesas: item.desks,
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
    });
    res.json({
      data: date,
      ativo: {
        ...instrument(detail.instrument, detail.instrument.id),
        resumo: summary(detail.summary),
        classe_de_ativo: detail.classification.assetClass,
        subclasse: detail.classification.subclass,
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
          mesa: { slug: h.desk.slug, nome: h.desk.name, origem: h.desk.source },
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/** A exposição própria de cada mesa (catálogo: `exposicao_por_mesa`). */
export const listDeskExposure: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as AssetDetailQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const r = await assetService.byDesk({ date, knownAt: asOf.knownAt });
    res.json({
      exposicao: {
        data: date,
        janela: { de: r.window.from, ate: r.window.to },
        mesas: r.desks.map((d) => ({
          mesa: d.slug,
          nome: d.name,
          valor: d.value,
          posicoes: d.positions,
          pct: d.pct,
        })),
        sem_ativo: { linhas: r.unmatched.lines, valor: r.unmatched.marketValue },
      },
    });
  } catch (error) {
    next(error);
  }
};
