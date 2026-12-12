import { projectionFromFlow, type FlowRow } from './cashFlow';
import { averageTicket, computeProjection, consolidateProjection } from './projection';
import type { ProjectionSummary, ProjectionView } from './projection';
import { projectMetrics, type CapitalMovement, type ProjectMetrics } from './exposure';
import type {
  PlannedMeasurement,
  PlannedMovement,
  PlannedValuation,
  ProjectFacts,
} from './legacyImport';
import {
  computePortfolioMetrics,
  type JCurvePoint,
  type PortfolioMetrics,
  type VintageCohort,
} from './portfolioMetrics';

/**
 * O dashboard do Real Estate Equity (pacote real-estate-equity, regra 1.10): TIR agregada, MOIC,
 * a carteira, o caixa consolidado projetado, o track record por projeto e o desempenho por safra.
 * Função pura que orquestra os motores (a tela lê o resultado, nunca soma posição nem refaz conta,
 * ADR 0008). Era o `fetchImobDashboard` do sistema anterior, que lia o banco a cada abertura.
 *
 * ATENÇÃO ao que os números são: os aportes e as distribuições são capital MODELADO pela planilha,
 * e o NAV é a marcação a 100% do projeto (ou aportado líquido + resultado projetado), nunca a
 * fatia do fundo. O dashboard mede o modelo contra o modelo até haver extrato real do veículo.
 */

export const DASHBOARD_METHOD_VERSION = '1.0.0';

/** Tudo o que o dashboard precisa de um projeto. */
export interface EquityProject {
  id: string;
  name: string;
  /** Os dados do projeto na planilha; a data de vigência (validFrom) é a data-base com que o sistema os conhece. */
  facts: (ProjectFacts & { validFrom?: string }) | null;
  flowRows: readonly FlowRow[];
  movements: readonly (PlannedMovement & { origin?: string })[];
  valuations: readonly PlannedValuation[];
  /** As medições de obra: o realizado do book (opcional; sem elas a obra só tem o previsto). */
  measurements?: readonly PlannedMeasurement[];
}

export interface TrackRecordRow {
  id: string;
  name: string;
  phase: string | null;
  /** O projeto entregue ou encerrado: é o que forma o track record. */
  delivered: boolean;
  vgv: number | null;
  units: number | null;
  averageTicket: number | null;
  /** O capital exigido (pior ponto da curva, depois do financiamento); nulo sem fluxo. */
  peakExposure: number | null;
  projectedProfit: number | null;
  irr: number | null;
  breakevenMonth: string | null;
  breakevenMonths: number | null;
  source: ProjectMetrics['source'];
}

export interface EquityDashboard {
  asOf: string;
  count: number;
  delivered: number;
  totalVgv: number;
  totalUnits: number;
  projectsWithUnits: number;
  portfolio: PortfolioMetrics;
  jCurve: JCurvePoint[];
  byVintage: VintageCohort[];
  /** O caixa consolidado projetado: o fluxo somado mês a mês. */
  consolidated: ProjectionSummary;
  exposureCurve: { month: string; cumulative: number }[];
  trackRecord: TrackRecordRow[];
  /** Os projetos sem fluxo importado: os números deles ficam vazios, e a tela diz. */
  projectsWithoutFlow: string[];
}

const DELIVERED_PHASES = new Set(['entregue', 'encerrado']);

/** O fluxo sem os meses em branco: o mês sem nenhuma rubrica lançada não é movimento. */
const hasValues = (row: FlowRow): boolean =>
  Object.entries(row).some(([key, value]) => key !== 'month' && key !== 'event' && value !== null);

export function projectionOf(flowRows: readonly FlowRow[]): ProjectionView | null {
  const rows = flowRows.filter(hasValues);
  return rows.length > 0 ? computeProjection(projectionFromFlow(rows)) : null;
}

/** O ano da safra: o do primeiro aporte, senão o do início da obra; nulo se nenhum dos dois. */
function vintageOf(project: EquityProject): number | null {
  const firstContribution = project.movements
    .filter((m) => m.kind === 'aporte')
    .map((m) => m.date)
    .sort()[0];
  const date = firstContribution ?? project.facts?.startDate ?? null;
  return date ? Number(date.slice(0, 4)) : null;
}

const toMovements = (movements: EquityProject['movements']): CapitalMovement[] =>
  movements.map((m) => ({
    date: m.date,
    kind: m.kind === 'aporte' ? 'contribution' : 'distribution',
    value: m.value,
  }));

export function buildEquityDashboard(
  projects: readonly EquityProject[],
  asOf: string,
): EquityDashboard {
  const computed = projects.map((project) => {
    const projection = projectionOf(project.flowRows);
    // A marcação mais recente vence; ela é a 100% do projeto.
    const latestValuation = [...project.valuations]
      .sort((a, b) => a.date.localeCompare(b.date))
      .pop();
    const movements = toMovements(project.movements);
    const metrics = projectMetrics({
      movements,
      projection,
      navOverride: latestValuation ? latestValuation.value : null,
      asOf,
    });
    return { project, projection, movements, metrics };
  });

  const consolidated = consolidateProjection(
    computed.map((c) => ({
      projectId: c.project.id,
      stakePct: 100,
      rows: (c.projection?.points ?? []).map((p) => ({
        month: p.month,
        beforeFinancing: p.beforeFinancing,
        afterFinancing: p.afterFinancing,
      })),
    })),
  );

  const { metrics, jCurve, byVintage } = computePortfolioMetrics(
    computed.map((c) => ({
      movements: c.movements,
      nav: c.metrics.navEstimate ?? 0,
      vintage: vintageOf(c.project),
    })),
    asOf,
  );

  const trackRecord: TrackRecordRow[] = computed
    .map(({ project, metrics: m }) => ({
      id: project.id,
      name: project.name,
      phase: project.facts?.phase ?? null,
      delivered: DELIVERED_PHASES.has(project.facts?.phase ?? ''),
      vgv: project.facts?.vgv ?? null,
      units: project.facts?.units ?? null,
      averageTicket: averageTicket(project.facts?.vgv, project.facts?.units),
      peakExposure: m.peakExposure,
      projectedProfit: m.projectedProfit,
      irr: m.projectedIrr,
      breakevenMonth: m.breakevenMonth,
      breakevenMonths: m.breakevenMonths,
      source: m.source,
    }))
    // Os entregues primeiro, e dentro de cada grupo o maior resultado; sem resultado, por último.
    .sort(
      (a, b) =>
        Number(b.delivered) - Number(a.delivered) ||
        (b.projectedProfit ?? -Infinity) - (a.projectedProfit ?? -Infinity),
    );

  return {
    asOf,
    count: projects.length,
    delivered: trackRecord.filter((t) => t.delivered).length,
    totalVgv: projects.reduce((acc, p) => acc + (p.facts?.vgv ?? 0), 0),
    totalUnits: projects.reduce((acc, p) => acc + (p.facts?.units ?? 0), 0),
    projectsWithUnits: projects.filter((p) => (p.facts?.units ?? 0) > 0).length,
    portfolio: metrics,
    jCurve,
    byVintage,
    consolidated: consolidated.summary,
    exposureCurve: consolidated.points.map((p) => ({
      month: p.month,
      cumulative: p.cumulativeAfter,
    })),
    trackRecord,
    projectsWithoutFlow: computed
      .filter((c) => c.metrics.source === 'none')
      .map((c) => c.project.name),
  };
}
