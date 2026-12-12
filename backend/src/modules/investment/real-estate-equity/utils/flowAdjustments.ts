import { emptyFlowRow, type FlowRow } from './cashFlow';
import { LEGACY_FLOW_COLUMNS } from './legacyImport';

/**
 * O ajuste do analista sobre o fluxo mensal (ADR 0013): a planilha é a base, e o ajuste vale por
 * cima dela, célula a célula (projeto, mês e rubrica). Função pura: recebe as linhas da base e os
 * ajustes que valem e devolve as linhas ajustadas e o que foi ajustado, com o valor da base de
 * agora ao lado (a planilha pode ter mudado depois do ajuste).
 */

export const FLOW_ADJUSTMENT_VERSION = '1.0.0';

/** As rubricas folha do fluxo: as que a planilha lança e o analista pode ajustar. */
export const FLOW_RUBRICS = [
  'unitsSold',
  'grossSales',
  'unitsCancelled',
  'cancelledSales',
  'unitRevenue',
  'delinquency',
  'inventory',
  'cancellationRefunds',
  'otherRevenue',
  'taxes',
  'constructionFee',
  'postConstruction',
  'construction',
  'constructionCost',
  'land',
  'managementFeeInvested',
  'managementFeePartner',
  'managementFee',
  'development',
  'marketing',
  'commercial',
  'otherExpenses',
  'financingDrawdown',
  'financingRepayment',
  'financingExpenses',
] as const satisfies readonly (keyof FlowRow)[];

export type FlowRubric = (typeof FLOW_RUBRICS)[number];

export const isFlowRubric = (value: string): value is FlowRubric =>
  (FLOW_RUBRICS as readonly string[]).includes(value);

/** O nome de cada rubrica no contrato da API (o da planilha, em português) e a chave do motor. */
export type FlowRubricId = keyof typeof LEGACY_FLOW_COLUMNS;
export const FLOW_RUBRIC_IDS = Object.keys(LEGACY_FLOW_COLUMNS) as [
  FlowRubricId,
  ...FlowRubricId[],
];
export const rubricKeyOf = (id: FlowRubricId): FlowRubric => LEGACY_FLOW_COLUMNS[id];
export const rubricIdOf = (key: FlowRubric): FlowRubricId =>
  FLOW_RUBRIC_IDS.find((id) => LEGACY_FLOW_COLUMNS[id] === key) as FlowRubricId;

/** Um ajuste que vale: o que o analista pôs, por quê e por quem. */
export interface FlowAdjustment {
  month: string;
  rubric: FlowRubric;
  value: number;
  reason: string;
  /** O valor da base quando o ajuste foi feito (nulo: a planilha não trazia a célula). */
  baseValueThen: number | null;
  recordedBy: string | null;
  /** Quando o sistema soube do ajuste (ISO). */
  knownFrom: string;
}

/** O ajuste já posto sobre a base de agora. */
export interface AppliedAdjustment extends FlowAdjustment {
  /** O que a base traz hoje para a célula (nulo: sem valor na planilha). */
  baseValueNow: number | null;
  /** A planilha mudou a célula depois do ajuste: o analista precisa olhar de novo. */
  baseChanged: boolean;
}

const TOLERANCE = 0.005;

const sameValue = (a: number | null, b: number | null): boolean =>
  a === null || b === null ? a === b : Math.abs(a - b) < TOLERANCE;

export function applyFlowAdjustments(
  rows: readonly FlowRow[],
  adjustments: readonly FlowAdjustment[],
): { rows: FlowRow[]; applied: AppliedAdjustment[] } {
  const byMonth = new Map<string, FlowRow>(rows.map((row) => [row.month, { ...row }]));
  const applied: AppliedAdjustment[] = [];

  for (const adjustment of adjustments) {
    const row = byMonth.get(adjustment.month) ?? emptyFlowRow(adjustment.month);
    const baseValueNow = row[adjustment.rubric];
    row[adjustment.rubric] = adjustment.value;
    byMonth.set(adjustment.month, row);
    applied.push({
      ...adjustment,
      baseValueNow,
      baseChanged: !sameValue(baseValueNow, adjustment.baseValueThen),
    });
  }

  return {
    rows: [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)),
    applied: applied.sort(
      (a, b) => a.month.localeCompare(b.month) || a.rubric.localeCompare(b.rubric),
    ),
  };
}
