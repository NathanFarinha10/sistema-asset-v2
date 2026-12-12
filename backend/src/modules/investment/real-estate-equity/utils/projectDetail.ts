import { computeFlowSeries, type FlowRow, type FlowSeriesRow } from './cashFlow';
import { runCapitalControl, type CapitalControlResult } from './capitalControl';
import {
  constructionCurve,
  projectTimeline,
  type ConstructionCurve,
  type ProjectTimeline,
} from './constructionCurve';
import { projectionOf, type EquityProject } from './dashboard';
import { dcfSensitivity, discountFlow, type DcfResult } from './dcf';
import {
  cashExposure,
  projectMetrics,
  type CapitalMovement,
  type ExposurePoint,
  type ProjectMetrics,
} from './exposure';
import type { PlannedMeasurement, PlannedValuation } from './legacyImport';
import type { ProjectionView } from './projection';

/**
 * A página de um empreendimento (pacote real-estate-equity, regras 1.2 a 1.5 e 1.10): a projeção de
 * caixa, a curva de obra, a rentabilidade, o capital modelado, o controle de capital, a marcação de
 * NAV com a ponte e o DCF. Função pura que orquestra os motores; a tela lê o resultado.
 *
 * Os números de capital são MODELADOS (colunas da planilha), e o NAV é a 100% do projeto, nunca a
 * fatia do fundo.
 */

export const PROJECT_DETAIL_METHOD_VERSION = '1.0.0';

/** A taxa de desconto padrão do DCF (% a.a.), a do sistema anterior. */
export const DEFAULT_DISCOUNT_RATE_PCT = 15;

export interface NavBridgePeriod {
  date: string;
  method: string;
  nav: number;
  contributions: number;
  distributions: number;
  /** A valorização no período: o NAV novo menos o anterior, descontados aportes e distribuições. */
  appreciation: number;
}

export interface NavBridge {
  netInvested: number;
  /** O NAV efetivo menos o aportado líquido. */
  appreciation: number;
  nav: number | null;
  /** Há marcação formal (laudo, DCF…)? Senão, o NAV é estimativa do modelo. */
  isAppraised: boolean;
  lastValuationDate: string | null;
  periods: NavBridgePeriod[];
}

/**
 * Decompõe a variação do NAV entre as marcações: o que foi aporte, o que foi distribuição e o que
 * foi valorização. Um movimento datado no dia de uma marcação conta no período que ela fecha.
 */
export function navBridge(
  movements: readonly CapitalMovement[],
  valuations: readonly PlannedValuation[],
  effectiveNav: number | null,
  netInvested: number,
): NavBridge {
  const ordered = [...valuations].sort((a, b) => a.date.localeCompare(b.date));
  let previousNav = 0;
  let previousDate = '0000-00-00';
  const periods: NavBridgePeriod[] = ordered.map((v) => {
    const within = (m: CapitalMovement) => m.date > previousDate && m.date <= v.date;
    const contributions = movements
      .filter((m) => m.kind === 'contribution' && within(m))
      .reduce((acc, m) => acc + m.value, 0);
    const distributions = movements
      .filter((m) => m.kind === 'distribution' && within(m))
      .reduce((acc, m) => acc + m.value, 0);
    const appreciation = v.value - previousNav - contributions + distributions;
    previousNav = v.value;
    previousDate = v.date;
    return {
      date: v.date,
      method: v.method,
      nav: v.value,
      contributions,
      distributions,
      appreciation,
    };
  });
  const last = ordered[ordered.length - 1] ?? null;
  return {
    netInvested,
    appreciation: effectiveNav === null ? 0 : effectiveNav - netInvested,
    nav: effectiveNav,
    isAppraised: last !== null,
    lastValuationDate: last?.date ?? null,
    periods,
  };
}

export interface ProjectDetail {
  id: string;
  name: string;
  facts: EquityProject['facts'];
  projection: ProjectionView | null;
  metrics: ProjectMetrics;
  curve: ConstructionCurve;
  timeline: ProjectTimeline;
  flowSeries: FlowSeriesRow[];
  movements: CapitalMovement[];
  exposure: ExposurePoint[];
  /** O controle de capital sobre o fluxo após o financiamento: modelado, não caixa. */
  capitalControl: CapitalControlResult | null;
  valuations: PlannedValuation[];
  navBridge: NavBridge;
  dcf: {
    ratePct: number;
    result: DcfResult;
    sensitivity: { ratePct: number; presentValue: number }[];
  } | null;
  measurements: PlannedMeasurement[];
}

export function buildProjectDetail(
  project: EquityProject & { measurements?: readonly PlannedMeasurement[] },
  asOf: string,
  discountRatePct: number = DEFAULT_DISCOUNT_RATE_PCT,
): ProjectDetail {
  const projection = projectionOf(project.flowRows);
  const movements: CapitalMovement[] = project.movements.map((m) => ({
    date: m.date,
    kind: m.kind === 'aporte' ? 'contribution' : 'distribution',
    value: m.value,
  }));
  const valuations = [...project.valuations].sort((a, b) => a.date.localeCompare(b.date));
  const latest = valuations[valuations.length - 1] ?? null;
  const metrics = projectMetrics({
    movements,
    projection,
    navOverride: latest ? latest.value : null,
    asOf,
  });

  const afterFlow =
    projection?.points.map((p) => ({ month: p.month, flow: p.afterFinancing })) ?? [];
  const referenceMonth = asOf.slice(0, 7);
  const rows: readonly FlowRow[] = project.flowRows;

  return {
    id: project.id,
    name: project.name,
    facts: project.facts,
    projection,
    metrics,
    curve: constructionCurve(rows, referenceMonth),
    timeline: projectTimeline(
      {
        projectId: project.id,
        name: project.name,
        stakePct: 100,
        status: project.facts?.phase ?? 'indefinida',
      },
      rows,
      referenceMonth,
      project.measurements ?? [],
    ),
    flowSeries: computeFlowSeries(
      rows.filter((r) =>
        Object.entries(r).some(([k, v]) => k !== 'month' && k !== 'event' && v !== null),
      ),
    ),
    movements,
    exposure: cashExposure(movements),
    capitalControl: projection
      ? runCapitalControl(projection.points.map((p) => ({ month: p.month, net: p.afterFinancing })))
      : null,
    valuations,
    navBridge: navBridge(movements, valuations, metrics.navEstimate, metrics.netInvested),
    dcf: projection
      ? {
          ratePct: discountRatePct,
          result: discountFlow(afterFlow, asOf, discountRatePct),
          sensitivity: dcfSensitivity(afterFlow, asOf, discountRatePct),
        }
      : null,
    measurements: [...(project.measurements ?? [])],
  };
}
