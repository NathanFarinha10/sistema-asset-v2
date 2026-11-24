/**
 * O fluxo mensal do empreendimento por rubrica e as fórmulas da planilha modelo (pacote
 * real-estate-equity, regra 1.4). As fórmulas foram lidas da planilha e conferidas linha a linha
 * nos projetos: as rubricas reproduzem a projeção (`antes_fin` e `apos_fin`) em 4.666 de 4.666
 * meses, com diferença máxima de R$ 0,03. Por isso a projeção deixa de ser uma tabela à parte: ela
 * é resultado destas fórmulas.
 *
 * Convenção de sinal: cada rubrica entra com o sinal que tem. Custo é lançado negativo, e positivo
 * é válido e significa estorno (crédito de imposto, devolução de taxa de gestão, acerto de obra).
 * Normalizar tudo para negativo tornava o estorno impossível e errava o total pelo dobro.
 */

export const CASH_FLOW_METHOD_VERSION = '1.0.0';

/** Uma linha mensal do fluxo da SPE. Nulo é "não lançado", nunca zero. */
export interface FlowRow {
  /** `AAAA-MM`. */
  month: string;
  /** O marco do mês, em texto livre da planilha ("Início Obra", "Entrega"). */
  event: string | null;
  // vendas
  unitsSold: number | null;
  grossSales: number | null;
  unitsCancelled: number | null;
  cancelledSales: number | null;
  // receita
  unitRevenue: number | null;
  delinquency: number | null;
  inventory: number | null;
  cancellationRefunds: number | null;
  otherRevenue: number | null;
  // custos
  taxes: number | null;
  constructionFee: number | null;
  postConstruction: number | null;
  construction: number | null;
  constructionCost: number | null;
  land: number | null;
  managementFeeInvested: number | null;
  managementFeePartner: number | null;
  managementFee: number | null;
  development: number | null;
  marketing: number | null;
  commercial: number | null;
  otherExpenses: number | null;
  // financiamento
  financingDrawdown: number | null;
  financingRepayment: number | null;
  financingExpenses: number | null;
}

type Numeric = Exclude<keyof FlowRow, 'month' | 'event'>;

const REVENUE: readonly Numeric[] = [
  'unitRevenue',
  'delinquency',
  'inventory',
  'cancellationRefunds',
  'otherRevenue',
];

/**
 * As rubricas que compõem o total de gastos. Entram `constructionCost` e `managementFee`, e NÃO as
 * parcelas deles: é o que a planilha faz. Nos projetos legados as parcelas vêm zeradas e só o
 * total está preenchido; somar as parcelas zeraria R$ 292 milhões de custo de obra em cinco
 * projetos.
 */
const COSTS: readonly Numeric[] = [
  'taxes',
  'constructionCost',
  'land',
  'managementFee',
  'development',
  'marketing',
  'commercial',
  'otherExpenses',
];

/** As parcelas que detalham um total, sem entrar na soma. */
export const PARCELS = {
  constructionCost: ['constructionFee', 'postConstruction', 'construction'],
  managementFee: ['managementFeeInvested', 'managementFeePartner'],
} as const satisfies Record<string, readonly Numeric[]>;

const value = (row: Partial<FlowRow>, key: Numeric): number => Number(row[key] ?? 0);
const sum = (row: Partial<FlowRow>, keys: readonly Numeric[]): number =>
  keys.reduce((total, key) => total + value(row, key), 0);

/** Vendas líquidas (unidades) = brutas + distratos, que já vêm negativos. */
export const netUnitsSold = (row: Partial<FlowRow>): number =>
  value(row, 'unitsSold') + value(row, 'unitsCancelled');

/** VGV líquido = bruto + distratado. */
export const netSales = (row: Partial<FlowRow>): number =>
  value(row, 'grossSales') + value(row, 'cancelledSales');

/** Receita = soma das rubricas de receita, cada uma com o próprio sinal. */
export const revenue = (row: Partial<FlowRow>): number => sum(row, REVENUE);

/** Total de gastos = soma das rubricas de custo, com o sinal de cada uma. */
export const totalCosts = (row: Partial<FlowRow>): number => sum(row, COSTS);

/** O fluxo antes do financiamento = receita + total de gastos. */
export const flowBeforeFinancing = (row: Partial<FlowRow>): number =>
  revenue(row) + totalCosts(row);

/** O saldo mensal (após o financiamento) = fluxo antes + liberação + amortização + despesas. */
export const flowAfterFinancing = (row: Partial<FlowRow>): number =>
  flowBeforeFinancing(row) +
  value(row, 'financingDrawdown') +
  value(row, 'financingRepayment') +
  value(row, 'financingExpenses');

/**
 * Uma parcela preenchida que não soma o total é erro de lançamento, não regra: devolve a diferença
 * quando há o que conferir, e nulo quando não há (sem detalhe lançado, ou fecha até o centavo).
 */
export function parcelDivergence(
  row: Partial<FlowRow>,
  total: keyof typeof PARCELS,
): number | null {
  const parcels = PARCELS[total];
  if (!parcels.some((key) => row[key] != null)) return null;
  const difference = sum(row, parcels) - value(row, total);
  return Math.abs(difference) < 0.005 ? null : difference;
}

export interface FlowSeriesRow {
  month: string;
  netUnitsSold: number;
  netSales: number;
  revenue: number;
  totalCosts: number;
  beforeFinancing: number;
  cumulativeBefore: number;
  monthlyBalance: number;
  cumulativeAfter: number;
  /** O custo de obra acumulado sobre o total, de 0 a 1 (derivado, nunca digitado). */
  constructionProgress: number;
}

/**
 * As colunas que dependem da série inteira, não de uma linha só: os dois acumulados e a evolução de
 * obra (custo de obra acumulado sobre o custo de obra total). A evolução usa o custo em módulo: o
 * que interessa é quanto de obra já foi feito, e um estorno pontual não faz a obra andar para trás.
 */
export function computeFlowSeries(rows: readonly FlowRow[]): FlowSeriesRow[] {
  const ordered = [...rows].sort((a, b) => a.month.localeCompare(b.month));
  const total = ordered.reduce((acc, r) => acc + Math.abs(value(r, 'constructionCost')), 0);

  let cumulativeBefore = 0;
  let cumulativeAfter = 0;
  let constructionDone = 0;
  return ordered.map((row) => {
    const before = flowBeforeFinancing(row);
    const after = flowAfterFinancing(row);
    cumulativeBefore += before;
    cumulativeAfter += after;
    constructionDone += Math.abs(value(row, 'constructionCost'));
    return {
      month: row.month,
      netUnitsSold: netUnitsSold(row),
      netSales: netSales(row),
      revenue: revenue(row),
      totalCosts: totalCosts(row),
      beforeFinancing: before,
      cumulativeBefore,
      monthlyBalance: after,
      cumulativeAfter,
      constructionProgress: total > 0 ? constructionDone / total : 0,
    };
  });
}

/** A projeção (antes e após o financiamento) derivada das rubricas, mês a mês. */
export function projectionFromFlow(
  rows: readonly FlowRow[],
): { month: string; beforeFinancing: number; afterFinancing: number }[] {
  return [...rows]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((row) => ({
      month: row.month,
      beforeFinancing: flowBeforeFinancing(row),
      afterFinancing: flowAfterFinancing(row),
    }));
}

/** Uma linha vazia, para montar fluxos nos testes e nas cargas. */
export const emptyFlowRow = (month: string): FlowRow => ({
  month,
  event: null,
  unitsSold: null,
  grossSales: null,
  unitsCancelled: null,
  cancelledSales: null,
  unitRevenue: null,
  delinquency: null,
  inventory: null,
  cancellationRefunds: null,
  otherRevenue: null,
  taxes: null,
  constructionFee: null,
  postConstruction: null,
  construction: null,
  constructionCost: null,
  land: null,
  managementFeeInvested: null,
  managementFeePartner: null,
  managementFee: null,
  development: null,
  marketing: null,
  commercial: null,
  otherExpenses: null,
  financingDrawdown: null,
  financingRepayment: null,
  financingExpenses: null,
});
