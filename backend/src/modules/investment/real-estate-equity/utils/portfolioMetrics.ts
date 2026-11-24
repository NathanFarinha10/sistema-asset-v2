import { annualIrr, type MonthlyValue } from './irr';
import type { CapitalMovement } from './exposure';

/**
 * As métricas institucionais de PE da carteira do Equity (pacote real-estate-equity, regra 1.10):
 * TVPI, DPI, RVPI, MOIC, TIR agregada, curva J e desempenho por safra. Funções puras; a data de
 * referência (onde o NAV entra como valor terminal) é parâmetro.
 *
 * ATENÇÃO: sobre capital MODELADO (colunas da planilha), as métricas medem o modelo contra o
 * modelo; só viram desempenho de verdade quando houver extrato real do veículo (armadilha 4).
 * Razão sobre capital zero é nula, nunca zero (não há o que dividir).
 */

export const PORTFOLIO_METHOD_VERSION = '1.0.0';

export interface Deal {
  movements: readonly CapitalMovement[];
  /** O NAV da posição, na mesma base dos movimentos. */
  nav: number;
  /** O ano da safra (ano do primeiro aporte, senão do início da obra); nulo fica fora das safras. */
  vintage: number | null;
}

export interface PortfolioMetrics {
  paidIn: number;
  distributions: number;
  nav: number;
  dpi: number | null;
  rvpi: number | null;
  /** TVPI = DPI + RVPI. */
  tvpi: number | null;
  /** O MOIC é o mesmo TVPI nesta definição (uma definição por número, ADR 0008). */
  moic: number | null;
  /** A TIR agregada, com o NAV como valor terminal; nula sem TIR utilizável. */
  pooledIrr: number | null;
}

export interface JCurvePoint {
  date: string;
  cumulativeContribution: number;
  cumulativeDistribution: number;
  cumulativeNet: number;
}

export interface VintageCohort {
  vintage: number;
  count: number;
  paidIn: number;
  distributions: number;
  nav: number;
  tvpi: number | null;
  dpi: number | null;
  irr: number | null;
}

/** A TIR agregada de um conjunto de fluxos datados; ignora o que é ruído (menos de 1 centésimo). */
export function pooledIrr(flows: readonly MonthlyValue[]): number | null {
  const valid = flows.filter((f) => Math.abs(f.value) > 1e-6);
  if (valid.length < 2) return null;
  return annualIrr(valid);
}

const ratio = (numerator: number, denominator: number): number | null =>
  denominator > 0 ? numerator / denominator : null;

export function computePortfolioMetrics(
  deals: readonly Deal[],
  asOf: string,
): { metrics: PortfolioMetrics; jCurve: JCurvePoint[]; byVintage: VintageCohort[] } {
  const allFlows: MonthlyValue[] = [];
  let paidIn = 0;
  let distributions = 0;
  let nav = 0;
  const byDate = new Map<string, { contribution: number; distribution: number }>();

  for (const deal of deals) {
    nav += deal.nav;
    for (const m of deal.movements) {
      const bucket = byDate.get(m.date) ?? { contribution: 0, distribution: 0 };
      if (m.kind === 'contribution') {
        paidIn += m.value;
        bucket.contribution += m.value;
        allFlows.push({ month: m.date, value: -m.value });
      } else {
        distributions += m.value;
        bucket.distribution += m.value;
        allFlows.push({ month: m.date, value: m.value });
      }
      byDate.set(m.date, bucket);
    }
  }
  if (nav > 0) allFlows.push({ month: asOf, value: nav });

  const dpi = ratio(distributions, paidIn);
  const rvpi = ratio(nav, paidIn);
  const metrics: PortfolioMetrics = {
    paidIn,
    distributions,
    nav,
    dpi,
    rvpi,
    tvpi: dpi === null || rvpi === null ? null : dpi + rvpi,
    moic: dpi === null || rvpi === null ? null : dpi + rvpi,
    pooledIrr: pooledIrr(allFlows),
  };

  // A curva J acumulada; o NAV entra como último ponto, na data de referência.
  const dates = [...byDate.keys()].sort();
  let cumulativeContribution = 0;
  let cumulativeDistribution = 0;
  const jCurve: JCurvePoint[] = dates.map((date) => {
    const bucket = byDate.get(date) as { contribution: number; distribution: number };
    cumulativeContribution += bucket.contribution;
    cumulativeDistribution += bucket.distribution;
    return {
      date,
      cumulativeContribution,
      cumulativeDistribution,
      cumulativeNet: cumulativeDistribution - cumulativeContribution,
    };
  });
  if (nav > 0 && jCurve.length > 0) {
    jCurve.push({
      date: asOf,
      cumulativeContribution,
      cumulativeDistribution: cumulativeDistribution + nav,
      cumulativeNet: cumulativeDistribution + nav - cumulativeContribution,
    });
  }

  const cohorts = new Map<
    number,
    { count: number; paidIn: number; distributions: number; nav: number; flows: MonthlyValue[] }
  >();
  for (const deal of deals) {
    if (deal.vintage === null) continue;
    const cohort = cohorts.get(deal.vintage) ?? {
      count: 0,
      paidIn: 0,
      distributions: 0,
      nav: 0,
      flows: [],
    };
    cohort.count += 1;
    cohort.nav += deal.nav;
    for (const m of deal.movements) {
      if (m.kind === 'contribution') {
        cohort.paidIn += m.value;
        cohort.flows.push({ month: m.date, value: -m.value });
      } else {
        cohort.distributions += m.value;
        cohort.flows.push({ month: m.date, value: m.value });
      }
    }
    if (deal.nav > 0) cohort.flows.push({ month: asOf, value: deal.nav });
    cohorts.set(deal.vintage, cohort);
  }
  const byVintage: VintageCohort[] = [...cohorts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([vintage, c]) => ({
      vintage,
      count: c.count,
      paidIn: c.paidIn,
      distributions: c.distributions,
      nav: c.nav,
      tvpi: ratio(c.distributions + c.nav, c.paidIn),
      dpi: ratio(c.distributions, c.paidIn),
      irr: pooledIrr(c.flows),
    }));

  return { metrics, jCurve, byVintage };
}
