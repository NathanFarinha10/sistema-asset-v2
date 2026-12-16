import { fundIdsInScope } from '@shared/database/managerScope';
import { describeAssetClass } from '@shared/domain/assetClassResolution';
import { restrictFundIds, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import { monthEndDates } from '@shared/domain/calendar';

import * as repository from '../repositories/assetRepository';
import { exposureByAssetClass } from '../utils/assetClassExposure';
import { summarizeHoldings } from '../utils/holdings';
import { latestPositionIdsAt } from '../utils/latestPositions';
import { positionEvolution } from '../utils/positionEvolution';

/**
 * Os fundos que a consulta alcança: o pedido (se houver) recortado pelo escopo por gestora da
 * pessoa. Sem `scope` (uso interno, sem requisição) vale o pedido como veio.
 */
async function reachableFunds(requested: string[] | undefined, scope: ManagerScope | undefined) {
  return restrictFundIds(requested, scope ? await fundIdsInScope(scope) : null);
}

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
 * Gestão › Ativos: o que os fundos têm, por ativo, a partir da última carteira de cada
 * classe até o dia. Filtra por busca no nome.
 */
export const assetService = {
  /**
   * A exposição própria de cada classe de ativo na data, da casa ou dos fundos de `fundIds`
   * (Gestão › Gestoras).
   */
  async byAssetClass(params: {
    date: string;
    knownAt: Date;
    fundIds?: string[];
    scope?: ManagerScope;
  }) {
    const { holdings, unmatched } = await repository.latestLines(
      params.date,
      params.knownAt,
      undefined,
      await reachableFunds(params.fundIds, params.scope),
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

  /**
   * A exposição própria por classe de ativo mês a mês até a data, da casa ou dos fundos de
   * `fundIds`: a mesma conta da exposição do dia, repetida por data (cada data usa a carteira
   * vigente de cada classe até ela).
   */
  async classEvolution(params: {
    date: string;
    knownAt: Date;
    fundIds?: string[];
    scope?: ManagerScope;
  }) {
    const positions = await repository.positionsUpTo(
      params.date,
      params.knownAt,
      await reachableFunds(params.fundIds, params.scope),
    );
    if (positions.length === 0) return { dates: [], series: [] };
    const first = positions.reduce((min, p) => (p.date < min ? p.date : min), positions[0].date);
    const dates = monthEndDates(first, params.date);
    const chosen = new Map(dates.map((date) => [date, latestPositionIdsAt(positions, date)]));
    const lines = await repository.linesOfPositions([...new Set([...chosen.values()].flat())]);
    const [info, inputs] = await Promise.all([
      repository.instruments([...new Set(lines.map((l) => l.instrumentId))]),
      repository.assetClassInputs(),
    ]);
    const describe = classifier(inputs, info);
    const linesByPosition = new Map<string, repository.PositionLine[]>();
    for (const line of lines) {
      const list = linesByPosition.get(line.positionId) ?? [];
      list.push(line);
      linesByPosition.set(line.positionId, list);
    }
    const series = dates
      .map((date) => ({
        date,
        classes: exposureByAssetClass(
          (chosen.get(date) ?? []).flatMap((id) =>
            (linesByPosition.get(id) ?? []).map((line) => {
              const { top } = describe(line.instrumentId);
              return {
                assetClassId: top?.id ?? null,
                assetClassName: top?.name ?? null,
                marketValue: line.marketValue,
                exposure: line.exposure,
              };
            }),
          ),
        ),
      }))
      .filter((point) => point.classes.length > 0);
    return { dates, series };
  },

  async list(params: { date: string; knownAt: Date; search?: string; scope?: ManagerScope }) {
    const { holdings, unmatched } = await repository.latestLines(
      params.date,
      params.knownAt,
      undefined,
      await reachableFunds(undefined, params.scope),
    );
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

  /**
   * A evolução da posição de um ativo mês a mês até a data: valor, quantidade, PU médio e a
   * variação dividida em efeito de quantidade e efeito de preço (`positionEvolution`).
   */
  async evolution(params: {
    instrumentId: string;
    date: string;
    knownAt: Date;
    scope?: ManagerScope;
  }) {
    const info = await repository.instruments([params.instrumentId]);
    if (!info.get(params.instrumentId)) {
      throw new AppError('Ativo não encontrado no cadastro.', 404, {
        code: 'ATIVO_NAO_ENCONTRADO',
      });
    }
    const positions = await repository.positionsUpTo(
      params.date,
      params.knownAt,
      await reachableFunds(undefined, params.scope),
    );
    const lines = await repository.linesOfInstrument(
      positions.map((p) => p.id),
      params.instrumentId,
    );
    if (lines.length === 0) return [];
    const held = new Set(lines.map((l) => l.positionId));
    const first = positions
      .filter((p) => held.has(p.id))
      .reduce((min, p) => (p.date < min ? p.date : min), params.date);
    return positionEvolution(positions, lines, monthEndDates(first, params.date));
  },

  /** Um ativo: o cadastro de hoje e cada classe que o detém, com a carteira. */
  async detail(params: {
    instrumentId: string;
    date: string;
    knownAt: Date;
    scope?: ManagerScope;
  }) {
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
      await reachableFunds(undefined, params.scope),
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
