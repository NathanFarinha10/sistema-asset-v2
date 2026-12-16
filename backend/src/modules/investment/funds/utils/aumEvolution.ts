import { latestByClass, type ClassPositionPoint } from './bigNumbers';

/**
 * A evolução do AUM bruto ao longo do tempo (motor puro, ADR 0008): em cada data, a carteira
 * vigente de cada subclasse (a mais recente até o dia) somada, no total e por gestora. A mesma conta
 * do AUM da casa, repetida por data; nada é deduzido de diferença entre fotos.
 */

export interface AumEvolutionPoint {
  date: string;
  /** O AUM bruto na data; nulo antes da primeira carteira. */
  aum: number | null;
  /** O AUM de cada gestora (a chave dela) na data. */
  byManager: Map<string, number>;
}

export function aumEvolution(
  points: ClassPositionPoint[],
  dates: string[],
  managerKeyOf: (fundId: string) => string,
): AumEvolutionPoint[] {
  return dates.map((date) => {
    const vigentes = latestByClass(points, date);
    const byManager = new Map<string, number>();
    for (const p of vigentes) {
      const key = managerKeyOf(p.fundId);
      byManager.set(key, (byManager.get(key) ?? 0) + p.netAssets);
    }
    return {
      date,
      aum: vigentes.length ? vigentes.reduce((sum, p) => sum + p.netAssets, 0) : null,
      byManager,
    };
  });
}

export interface ManagerGrowth {
  key: string;
  /** O AUM da gestora na data final e na inicial (nulo se ela ainda não tinha carteira). */
  current: number;
  previous: number | null;
  /** Variação em %, nula sem AUM anterior. */
  pct: number | null;
}

/** O crescimento de cada gestora entre duas datas (a anterior é a de comparação). */
export function managerGrowth(
  current: AumEvolutionPoint,
  previous: AumEvolutionPoint | null,
): ManagerGrowth[] {
  return [...current.byManager.entries()].map(([key, value]) => {
    const before = previous?.byManager.get(key) ?? null;
    return {
      key,
      current: value,
      previous: before,
      pct: before ? (value / before - 1) * 100 : null,
    };
  });
}

/**
 * A concentração dos fundos no AUM: o maior fundo e os três maiores, em % do AUM (a lista chega
 * ordenada do maior para o menor, com a participação de cada um).
 */
export function fundConcentration(funds: { fundName: string; pct: number }[]) {
  const sorted = [...funds].sort((a, b) => b.pct - a.pct);
  return {
    largest: sorted[0] ? { name: sorted[0].fundName, pct: sorted[0].pct } : null,
    topThreePct: sorted.slice(0, 3).reduce((sum, f) => sum + f.pct, 0),
    funds: sorted.length,
  };
}
