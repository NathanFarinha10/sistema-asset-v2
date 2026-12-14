/**
 * O custo médio e o resultado acumulado de cada linha da carteira do dia: junta o que o
 * repository leu do histórico (primeira carteira em que cada ativo aparece, movimentações e eventos
 * decididos pelo analista) e chama o motor `positionCost`. Puro.
 *
 * O custo se calcula por ativo (instrumento do cadastro), não por linha: um ativo em dois lotes tem
 * o mesmo custo médio nas duas linhas, e o custo de cada linha é o custo médio × a quantidade dela.
 */

import type { PositionEventKind } from '@shared/domain/positionEvents';

import {
  positionCost,
  summarizeCosts,
  type BaselineLot,
  type CostAnchor,
  type CostBasis,
  type CostStatus,
  type CostStep,
  type CostSummary,
  type PositionCost,
} from './positionCost';

/** A linha da carteira do dia, só com o que o custo precisa. */
export interface CostLine {
  order: number;
  block: string;
  /** O instrumento do cadastro (já com o reconhecimento da cota de fundo pelo CNPJ). */
  instrumentId: string | null;
  issuerCnpj: string | null;
  quantity: number | null;
  marketValue: number;
  operation: string | null;
}

/** Uma linha do ativo numa carteira anterior: o ponto de partida do custo. */
export interface BaselineRow {
  date: string;
  /** Nulo na cota de fundo que o arquivo mandou com ISIN de preenchimento. */
  instrumentId: string | null;
  issuerCnpj: string | null;
  quantity: number | null;
  unitPrice: number | null;
  purchasePrice: number | null;
}

export interface MovementRow {
  instrumentId: string | null;
  date: string;
  kind: 'compra' | 'venda';
  quantity: number;
  unitPrice: number | null;
}

export interface EventRow {
  instrumentId: string | null;
  date: string;
  kind: PositionEventKind;
  quantityBefore: number;
  quantityAfter: number;
}

/** Um preço médio informado pelo analista (vigente e não anulado). */
export interface AnchorRow extends CostAnchor {
  instrumentId: string;
}

export interface CostHistory {
  /** Os preços médios informados, do mais antigo para o mais recente (o último vale). */
  anchors: readonly AnchorRow[];
  baselines: readonly BaselineRow[];
  movements: readonly MovementRow[];
  events: readonly EventRow[];
}

export interface LineCost {
  status: CostStatus;
  /** Custo por unidade das quantidades em carteira. */
  averageCost: number | null;
  /** Custo médio × a quantidade da linha. */
  totalCost: number | null;
  accumulatedResult: number | null;
  accumulatedReturnPct: number | null;
  basis: CostBasis | null;
  since: string | null;
}

const noCost = (status: CostStatus): LineCost => ({
  status,
  averageCost: null,
  totalCost: null,
  accumulatedResult: null,
  accumulatedReturnPct: null,
  basis: null,
  since: null,
});

/** A linha não tem quantidade a comparar com um custo: caixa, imóvel, linha zerada. */
const isNotApplicable = (line: CostLine): boolean =>
  line.block === 'caixa' || line.quantity === null || line.quantity <= 0;

/**
 * As linhas de partida do ativo: as da primeira carteira em que ele aparece. A cota de fundo com
 * ISIN de preenchimento não tem instrumento gravado nas carteiras antigas; ela se reconhece pelo
 * CNPJ do fundo investido, como na leitura da carteira do dia.
 */
function baselineOf(
  line: CostLine,
  rows: readonly BaselineRow[],
): { date: string; lots: BaselineLot[] } | null {
  const mine = rows.filter(
    (row) =>
      row.instrumentId === line.instrumentId ||
      (row.instrumentId === null &&
        line.block === 'cotas' &&
        line.issuerCnpj !== null &&
        row.issuerCnpj === line.issuerCnpj),
  );
  if (mine.length === 0) return null;
  const date = mine.reduce((first, row) => (row.date < first ? row.date : first), mine[0].date);
  return {
    date,
    lots: mine
      .filter((row) => row.date === date)
      .map((row) => ({
        quantity: row.quantity,
        unitPrice: row.unitPrice,
        purchasePrice: row.purchasePrice,
      })),
  };
}

/** O custo de cada linha da carteira, pela ordem da linha. */
export function costOfLines(
  lines: readonly CostLine[],
  history: CostHistory,
): Map<number, LineCost> {
  const out = new Map<number, LineCost>();
  const byInstrument = new Map<string, CostLine[]>();
  for (const line of lines) {
    if (isNotApplicable(line)) {
      out.set(line.order, noCost('nao_se_aplica'));
    } else if (line.instrumentId === null) {
      out.set(line.order, noCost('sem_instrumento'));
    } else {
      byInstrument.set(line.instrumentId, [...(byInstrument.get(line.instrumentId) ?? []), line]);
    }
  }

  for (const [instrumentId, group] of byInstrument) {
    const quantity = group.reduce((sum, line) => sum + (line.quantity as number), 0);
    const value = group.reduce((sum, line) => sum + line.marketValue, 0);
    const baseline = baselineOf(group[0], history.baselines);
    const anchors = history.anchors
      .filter((a) => a.instrumentId === instrumentId)
      .sort((a, b) => a.date.localeCompare(b.date));
    const anchor = anchors.length > 0 ? anchors[anchors.length - 1] : null;
    const steps: CostStep[] = [
      ...history.movements
        .filter((m) => m.instrumentId === instrumentId)
        .map((m) => ({ type: 'movimentacao' as const, ...m })),
      ...history.events
        .filter((e) => e.instrumentId === instrumentId)
        .map((e) => ({ type: 'evento' as const, ...e })),
    ];
    const cost: PositionCost = positionCost({
      currentQuantity: quantity,
      currentValue: value,
      short: group.some((line) => line.operation === 'V'),
      baselineDate: baseline?.date ?? null,
      baselineLots: baseline?.lots ?? [],
      anchor,
      steps,
    });
    for (const line of group) {
      if (cost.status !== 'calculado' || cost.averageCost === null) {
        out.set(line.order, noCost(cost.status));
        continue;
      }
      const totalCost = cost.averageCost * (line.quantity as number);
      out.set(line.order, {
        status: 'calculado',
        averageCost: cost.averageCost,
        totalCost,
        accumulatedResult: line.marketValue - totalCost,
        accumulatedReturnPct: totalCost > 0 ? (line.marketValue / totalCost - 1) * 100 : null,
        basis: cost.basis,
        since: cost.since,
      });
    }
  }
  return out;
}

/** O resultado acumulado total das linhas (a soma das que têm custo) e a cobertura. */
export function totalCostSummary(costs: Iterable<LineCost>): CostSummary {
  return summarizeCosts([...costs]);
}
