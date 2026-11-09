import { pathToRoot, resolveAssetClass, resolveDesk } from '@shared/domain/deskResolution';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/assetRepository';
import { exposureByDesk } from '../utils/deskExposure';
import { summarizeHoldings, type Holding } from '../utils/holdings';

/** Sem acento e em minúsculas, para a busca achar "Imobiliário" digitando "imobiliario". */
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export interface PositionDesk {
  slug: string | null;
  name: string | null;
  source: string | null;
}

/**
 * A classe de ativo e a mesa de cada posição (ADR 0012, fase 2): a exceção da posição, a regra
 * da classe de ativo (a mais específica) ou o valor herdado do instrumento.
 */
function classifier(inputs: repository.DeskInputs, info: Map<string, repository.InstrumentInfo>) {
  const assetClassOf = (instrumentId: string) => {
    const instrument = info.get(instrumentId);
    return resolveAssetClass({
      instrumentException: inputs.assetClassException.get(instrumentId) ?? null,
      categoryDefault: instrument
        ? (inputs.categoryDefault.get(instrument.category) ?? null)
        : null,
    });
  };
  const deskOf = (holding: Pick<Holding, 'fundId' | 'instrumentId'>): PositionDesk => {
    const assetClass = assetClassOf(holding.instrumentId);
    const resolved = resolveDesk({
      positionOverride: inputs.overrides.get(`${holding.fundId}|${holding.instrumentId}`) ?? null,
      assetClassPath: assetClass.nodeId ? pathToRoot(assetClass.nodeId, inputs.parentOf) : [],
      rules: inputs.rules,
      legacySlug: info.get(holding.instrumentId)?.desk ?? null,
    });
    const desk = resolved.deskId ? inputs.desks.get(resolved.deskId) : undefined;
    const legacy = resolved.legacySlug
      ? [...inputs.desks.values()].find((d) => d.slug === resolved.legacySlug)
      : undefined;
    return {
      slug: desk?.slug ?? resolved.legacySlug,
      name: desk?.name ?? legacy?.name ?? resolved.legacySlug,
      source: resolved.source,
    };
  };
  /** O nome da classe de ativo de topo e da subclasse, para mostrar na tela. */
  const assetClassNames = (instrumentId: string) => {
    const { nodeId, source } = assetClassOf(instrumentId);
    if (!nodeId) return { assetClass: null, subclass: null, source: null };
    const path = pathToRoot(nodeId, inputs.parentOf);
    const top = path[path.length - 1];
    return {
      assetClass: inputs.nodeName.get(top) ?? null,
      subclass: path.length > 1 ? (inputs.nodeName.get(path[0]) ?? null) : null,
      source,
    };
  };
  return { deskOf, assetClassNames };
}

/**
 * Operação › Ativos: o que os fundos têm, por ativo, a partir da última carteira de cada
 * classe até o dia. Filtra por mesa (a de cada posição) e por busca no nome.
 */
export const assetService = {
  /** A exposição própria de cada mesa na data (Dashboard Geral › Visão da gestora). */
  async byDesk(params: { date: string; knownAt: Date }) {
    const { holdings, unmatched } = await repository.latestLines(params.date, params.knownAt);
    const [info, inputs] = await Promise.all([
      repository.instruments([...new Set(holdings.map((h) => h.instrumentId))]),
      repository.deskInputs(),
    ]);
    const { deskOf } = classifier(inputs, info);
    const desks = exposureByDesk(
      holdings.map((h) => {
        const desk = deskOf(h);
        return {
          deskSlug: desk.slug,
          deskName: desk.name,
          marketValue: h.marketValue,
          exposure: h.exposure,
        };
      }),
    );
    const dates = holdings.map((h) => h.date).sort();
    return {
      desks,
      unmatched,
      window: { from: dates[0] ?? null, to: dates[dates.length - 1] ?? null },
    };
  },

  async list(params: { date: string; knownAt: Date; desk?: string; search?: string }) {
    const { holdings, unmatched } = await repository.latestLines(params.date, params.knownAt);
    const [info, inputs] = await Promise.all([
      repository.instruments([...new Set(holdings.map((h) => h.instrumentId))]),
      repository.deskInputs(),
    ]);
    const { deskOf, assetClassNames } = classifier(inputs, info);
    // A mesa é da posição: o mesmo ativo pode estar em mesas diferentes em fundos diferentes.
    const withDesk = holdings.map((h) => ({ holding: h, desk: deskOf(h) }));
    const kept = params.desk ? withDesk.filter((h) => h.desk.slug === params.desk) : withDesk;
    const desksOf = new Map<string, Set<string>>();
    for (const { holding, desk } of kept) {
      const names = desksOf.get(holding.instrumentId) ?? new Set<string>();
      if (desk.name) names.add(desk.name);
      desksOf.set(holding.instrumentId, names);
    }
    const term = params.search ? normalize(params.search) : null;
    const items = summarizeHoldings(kept.map((h) => h.holding))
      .map((summary) => ({
        summary,
        instrument: info.get(summary.instrumentId) ?? null,
        desks: [...(desksOf.get(summary.instrumentId) ?? [])].sort(),
        classification: assetClassNames(summary.instrumentId),
      }))
      .filter(({ instrument }) => !term || normalize(instrument?.name ?? '').includes(term))
      .sort((a, b) => b.summary.marketValue - a.summary.marketValue);
    return { items, unmatched };
  },

  /** Um ativo: o cadastro de hoje e cada classe que o detém, com a carteira e a mesa. */
  async detail(params: { instrumentId: string; date: string; knownAt: Date }) {
    const info = await repository.instruments([params.instrumentId]);
    const instrument = info.get(params.instrumentId);
    if (!instrument) {
      throw new AppError('Ativo não encontrado no cadastro.', 404, {
        code: 'ATIVO_NAO_ENCONTRADO',
      });
    }
    const { holdings } = await repository.latestLines(
      params.date,
      params.knownAt,
      params.instrumentId,
    );
    const [summary] = summarizeHoldings(holdings);
    const [names, inputs] = await Promise.all([
      repository.fundAndClassNames(
        [...new Set(holdings.map((h) => h.fundId))],
        [...new Set(holdings.map((h) => h.classId))],
      ),
      repository.deskInputs(),
    ]);
    const { deskOf, assetClassNames } = classifier(inputs, info);
    return {
      instrument,
      summary: summary ?? null,
      classification: assetClassNames(params.instrumentId),
      holders: holdings
        .map((h) => ({
          ...h,
          fundName: names.funds.get(h.fundId) ?? h.fundId,
          className: names.classes.get(h.classId) ?? null,
          desk: deskOf(h),
        }))
        .sort((a, b) => b.marketValue - a.marketValue),
    };
  },
};
