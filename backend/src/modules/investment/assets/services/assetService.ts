import { describeAssetClass } from '@shared/domain/assetClassResolution';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/assetRepository';
import { exposureByAssetClass } from '../utils/assetClassExposure';
import { summarizeHoldings } from '../utils/holdings';

/** Sem acento e em minúsculas, para a busca achar "Imobiliário" digitando "imobiliario". */
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * A classe de ativo de cada ativo (ADR 0012): a exceção do ativo ou o padrão da categoria. A
 * classe é do ativo, e não da posição: o mesmo ativo tem a mesma classe em todos os fundos.
 */
function classifier(
  inputs: Awaited<ReturnType<typeof repository.assetClassInputs>>,
  info: Map<string, repository.InstrumentInfo>,
) {
  return (instrumentId: string) =>
    describeAssetClass(inputs, {
      id: instrumentId,
      category: info.get(instrumentId)?.category ?? null,
    });
}

/**
 * Operação › Ativos: o que os fundos têm, por ativo, a partir da última carteira de cada
 * classe até o dia. Filtra por busca no nome.
 */
export const assetService = {
  /**
   * A exposição própria de cada classe de ativo na data, da casa ou dos fundos de `fundIds`
   * (Operação › Gestoras).
   */
  async byAssetClass(params: { date: string; knownAt: Date; fundIds?: string[] }) {
    const { holdings, unmatched } = await repository.latestLines(
      params.date,
      params.knownAt,
      undefined,
      params.fundIds,
    );
    const [info, inputs] = await Promise.all([
      repository.instruments([...new Set(holdings.map((h) => h.instrumentId))]),
      repository.assetClassInputs(),
    ]);
    const describe = classifier(inputs, info);
    const classes = exposureByAssetClass(
      holdings.map((h) => {
        const { top } = describe(h.instrumentId);
        return {
          assetClassId: top?.id ?? null,
          assetClassName: top?.name ?? null,
          marketValue: h.marketValue,
          exposure: h.exposure,
        };
      }),
    );
    const dates = holdings.map((h) => h.date).sort();
    return {
      classes,
      unmatched,
      window: { from: dates[0] ?? null, to: dates[dates.length - 1] ?? null },
    };
  },

  async list(params: { date: string; knownAt: Date; search?: string }) {
    const { holdings, unmatched } = await repository.latestLines(params.date, params.knownAt);
    const [info, inputs] = await Promise.all([
      repository.instruments([...new Set(holdings.map((h) => h.instrumentId))]),
      repository.assetClassInputs(),
    ]);
    const describe = classifier(inputs, info);
    const term = params.search ? normalize(params.search) : null;
    const items = summarizeHoldings(holdings)
      .map((summary) => ({
        summary,
        instrument: info.get(summary.instrumentId) ?? null,
        classification: describe(summary.instrumentId),
      }))
      .filter(({ instrument }) => !term || normalize(instrument?.name ?? '').includes(term))
      .sort((a, b) => b.summary.marketValue - a.summary.marketValue);
    return { items, unmatched };
  },

  /** Um ativo: o cadastro de hoje e cada classe que o detém, com a carteira. */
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
      repository.assetClassInputs(),
    ]);
    const describe = classifier(inputs, info);
    return {
      instrument,
      summary: summary ?? null,
      classification: describe(params.instrumentId),
      holders: holdings
        .map((h) => ({
          ...h,
          fundName: names.funds.get(h.fundId) ?? h.fundId,
          className: names.classes.get(h.classId) ?? null,
        }))
        .sort((a, b) => b.marketValue - a.marketValue),
    };
  },
};
