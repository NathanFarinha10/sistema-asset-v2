/**
 * O custo médio histórico de uma posição e o resultado acumulado dela (ADR 0008; metodologia
 * `POSITION_COST_VERSION`). Função pura: recebe o que o repository leu e devolve o número com a
 * situação dele. Nunca inventa custo: quando o histórico não explica a quantidade de hoje, o
 * resultado é "sem custo" e a razão vem junto (regra de dado 1: nada de deduzir operação em
 * silêncio, nem aqui).
 *
 * O método é o do custo médio, sobre as quantidades que ainda estão na carteira:
 *
 * 0. **Preço médio informado** (adendo de 15/12/2026) — quando o analista informou o preço médio
 *    da posição, ele é o ponto de partida e vale mais que os dois abaixo: a quantidade informada ×
 *    o preço médio, como a posição ao fim do dia informado. Só as decisões **depois** desse dia
 *    mexem no custo (a compra soma ao custo médio ponderado, a venda tira ao custo médio); o que
 *    foi decidido até lá já está dentro do número informado.
 * 1. **Ponto de partida** — a primeira carteira publicada da subclasse em que o ativo aparece. O custo
 *    é a quantidade × o PU de compra que o arquivo traz (`pucompra`, nos títulos), e, sem ele, a
 *    quantidade × o PU da própria carteira (o ativo "entra" pelo preço do primeiro dia visto).
 *    Se uma compra confirmada naquele dia explica toda a quantidade (o ativo entrou naquele dia),
 *    vale o preço da compra.
 * 2. **Depois do ponto de partida**, as decisões do analista, em ordem de data: a compra soma
 *    quantidade e custo; a venda tira quantidade ao custo médio; vencimento e amortização tiram
 *    quantidade ao custo médio; grupamento, desdobramento e bonificação mudam a quantidade sem mexer
 *    no custo total (o custo médio se refaz). Evento "outro" não diz o que fez com o custo: a
 *    posição fica sem custo.
 * 3. **Conferência** — a quantidade a que o histórico chega tem de ser a da carteira. Se não for,
 *    há movimentação que ninguém decidiu e a posição fica sem custo.
 *
 * O resultado é o não realizado das quantidades em carteira: valor atual − custo. O que já foi
 * vendido, amortizado ou pago não entra.
 */

import type { PositionEventKind } from '@shared/domain/positionEvents';

export const POSITION_COST_VERSION = '1.1.0';

/** Por que a posição tem ou não tem custo. */
export type CostStatus =
  | 'calculado'
  /** O ativo não tem instrumento no cadastro, então não há histórico a seguir. */
  | 'sem_instrumento'
  /** Nenhuma carteira anterior (ou só esta) traz o ativo com quantidade e preço. */
  | 'sem_historico'
  /** O histórico e as decisões não chegam à quantidade de hoje: há variação sem decisão. */
  | 'quantidade_nao_explicada'
  /** Uma compra confirmada sem preço, ou ponto de partida sem PU. */
  | 'preco_ausente'
  /** Um evento "outro" mexeu na quantidade sem dizer o que fez com o custo. */
  | 'evento_sem_custo'
  /** Posição vendida (operação V): o custo médio não se aplica. */
  | 'posicao_vendida'
  /** Caixa, imóvel e o que não tem quantidade: não há custo a comparar. */
  | 'nao_se_aplica';

/** De onde saiu o custo de partida. */
export type CostBasis =
  'pu_de_compra' | 'primeira_carteira' | 'movimentacao' | 'preco_medio_informado';

/** Uma linha do ativo na primeira carteira em que ele aparece (pode haver mais de uma: lotes). */
export interface BaselineLot {
  quantity: number | null;
  unitPrice: number | null;
  /** O PU de compra que o arquivo traz (`pucompra`), quando traz. */
  purchasePrice: number | null;
}

/** Uma decisão do analista depois do ponto de partida. */
export type CostStep =
  | {
      type: 'movimentacao';
      date: string;
      kind: 'compra' | 'venda';
      quantity: number;
      unitPrice: number | null;
    }
  | {
      type: 'evento';
      date: string;
      kind: PositionEventKind;
      quantityBefore: number;
      quantityAfter: number;
    };

/** O preço médio que o analista informou: a posição ao fim do dia `date`. */
export interface CostAnchor {
  date: string;
  quantity: number;
  averagePrice: number;
}

export interface PositionCostInput {
  currentQuantity: number | null;
  /** O valor de mercado da linha na carteira. */
  currentValue: number;
  /** A linha é posição vendida (operação V). */
  short: boolean;
  /** A data da primeira carteira em que o ativo aparece; nulo sem histórico. */
  baselineDate: string | null;
  baselineLots: readonly BaselineLot[];
  /** O preço médio informado vigente na data da carteira, se há; vale mais que o histórico. */
  anchor?: CostAnchor | null;
  /** As decisões do analista, do ponto de partida até a data da carteira. */
  steps: readonly CostStep[];
}

export interface PositionCost {
  status: CostStatus;
  /** Custo por unidade das quantidades em carteira. */
  averageCost: number | null;
  /** Custo médio × quantidade. */
  totalCost: number | null;
  /** Valor atual − custo total, em reais. */
  accumulatedResult: number | null;
  /** Valor atual ÷ custo total − 1, em %. Nulo quando o custo é zero. */
  accumulatedReturnPct: number | null;
  basis: CostBasis | null;
  /** O dia em que o custo começa a contar. */
  since: string | null;
}

const none = (status: CostStatus): PositionCost => ({
  status,
  averageCost: null,
  totalCost: null,
  accumulatedResult: null,
  accumulatedReturnPct: null,
  basis: null,
  since: null,
});

/** Quanto a quantidade do histórico pode destoar da lida (arredondamento das cotas). */
const quantityTolerance = (quantity: number): number => Math.max(1e-4, Math.abs(quantity) * 1e-9);

const positive = (value: number | null): value is number => value !== null && value > 0;

interface Baseline {
  quantity: number;
  cost: number;
  basis: CostBasis;
}

/** O custo da primeira carteira em que o ativo aparece; nulo quando falta quantidade ou preço. */
function snapshotBaseline(
  lots: readonly BaselineLot[],
): Baseline | 'sem_historico' | 'preco_ausente' {
  if (lots.length === 0 || lots.some((lot) => !positive(lot.quantity))) return 'sem_historico';
  const quantity = lots.reduce((sum, lot) => sum + (lot.quantity as number), 0);
  if (lots.every((lot) => positive(lot.purchasePrice))) {
    const cost = lots.reduce(
      (sum, lot) => sum + (lot.quantity as number) * (lot.purchasePrice as number),
      0,
    );
    return { quantity, cost, basis: 'pu_de_compra' };
  }
  if (lots.every((lot) => lot.unitPrice !== null && lot.unitPrice >= 0)) {
    const cost = lots.reduce(
      (sum, lot) => sum + (lot.quantity as number) * (lot.unitPrice as number),
      0,
    );
    return { quantity, cost, basis: 'primeira_carteira' };
  }
  return 'preco_ausente';
}

type Walk = { quantity: number; cost: number } | { failed: CostStatus };

/** Aplica as decisões, em ordem, sobre a quantidade e o custo de partida. */
function walk(start: { quantity: number; cost: number }, steps: readonly CostStep[]): Walk {
  let { quantity, cost } = start;
  for (const step of steps) {
    if (step.type === 'movimentacao') {
      if (step.kind === 'compra') {
        if (step.unitPrice === null) return { failed: 'preco_ausente' };
        cost += step.quantity * step.unitPrice;
        quantity += step.quantity;
      } else {
        if (quantity > 0) cost *= Math.max(quantity - step.quantity, 0) / quantity;
        quantity -= step.quantity;
      }
      continue;
    }
    const delta = step.quantityAfter - step.quantityBefore;
    if (step.kind === 'outro') return { failed: 'evento_sem_custo' };
    if (step.kind === 'vencimento' || step.kind === 'amortizacao') {
      if (quantity > 0) cost *= Math.max(quantity + delta, 0) / quantity;
    }
    // Grupamento, desdobramento e bonificação: a quantidade muda, o custo total fica.
    quantity += delta;
  }
  return { quantity, cost };
}

/**
 * O custo a partir do preço médio informado. A quantidade informada tem de levar, pelas decisões
 * depois da data-base, à quantidade da carteira; se não leva, há variação sem decisão e a posição
 * fica sem custo (o preço informado não autoriza deduzir operação).
 */
function anchoredCost(input: PositionCostInput, anchor: CostAnchor, current: number): PositionCost {
  const after = [...input.steps]
    .filter((step) => step.date > anchor.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  const result = walk(
    { quantity: anchor.quantity, cost: anchor.quantity * anchor.averagePrice },
    after,
  );
  if ('failed' in result) return none(result.failed);
  if (Math.abs(result.quantity - current) > quantityTolerance(current)) {
    return none('quantidade_nao_explicada');
  }
  return {
    status: 'calculado',
    averageCost: result.cost / current,
    totalCost: result.cost,
    accumulatedResult: input.currentValue - result.cost,
    accumulatedReturnPct: result.cost > 0 ? (input.currentValue / result.cost - 1) * 100 : null,
    basis: 'preco_medio_informado',
    since: anchor.date,
  };
}

/**
 * O custo médio e o resultado acumulado de uma posição. Sem histórico que explique a quantidade
 * de hoje, devolve a situação e nenhum número.
 */
export function positionCost(input: PositionCostInput): PositionCost {
  if (input.short) return none('posicao_vendida');
  const current = input.currentQuantity;
  if (current === null || current <= 0) return none('nao_se_aplica');
  if (input.anchor) return anchoredCost(input, input.anchor, current);
  if (input.baselineDate === null) return none('sem_historico');

  const baseDate = input.baselineDate;
  const steps = [...input.steps].sort((a, b) => a.date.localeCompare(b.date));
  const after = steps.filter((step) => step.date > baseDate);

  // O ativo entrou no dia do ponto de partida: as compras daquele dia explicam a quantidade e
  // trazem o preço pago, que vale mais que o PU de mercado do primeiro dia.
  const entry = steps.filter((step) => step.date === baseDate);
  const baseline = snapshotBaseline(input.baselineLots);
  if (baseline === 'sem_historico' || baseline === 'preco_ausente') return none(baseline);

  const entryMoved = entry.reduce(
    (sum, step) =>
      step.type === 'movimentacao' ? sum + (step.kind === 'compra' ? 1 : -1) * step.quantity : sum,
    0,
  );
  const entryExplains =
    entry.length > 0 &&
    entry.every((step) => step.type === 'movimentacao') &&
    Math.abs(entryMoved - baseline.quantity) <= quantityTolerance(baseline.quantity);

  const attempts: {
    start: { quantity: number; cost: number };
    steps: readonly CostStep[];
    basis: CostBasis;
  }[] = [];
  if (entryExplains) {
    attempts.push({
      start: { quantity: 0, cost: 0 },
      steps: [...entry, ...after],
      basis: 'movimentacao',
    });
  }
  attempts.push({ start: baseline, steps: after, basis: baseline.basis });

  let failure: CostStatus = 'quantidade_nao_explicada';
  for (const attempt of attempts) {
    const result = walk(attempt.start, attempt.steps);
    if ('failed' in result) {
      failure = result.failed;
      continue;
    }
    if (Math.abs(result.quantity - current) > quantityTolerance(current)) {
      failure = 'quantidade_nao_explicada';
      continue;
    }
    const totalCost = result.cost;
    return {
      status: 'calculado',
      averageCost: totalCost / current,
      totalCost,
      accumulatedResult: input.currentValue - totalCost,
      accumulatedReturnPct: totalCost > 0 ? (input.currentValue / totalCost - 1) * 100 : null,
      basis: attempt.basis,
      since: baseDate,
    };
  }
  return none(failure);
}

export interface CostSummary {
  /** A soma do resultado acumulado das posições com custo, em reais. */
  total: number;
  /** Quantas posições entram na soma. */
  withCost: number;
  /** Quantas posições têm custo a comparar (o caixa e o que não tem quantidade ficam de fora). */
  applicable: number;
  /** Todas as posições aplicáveis têm custo: a soma é o resultado da carteira inteira. */
  complete: boolean;
}

/**
 * O resultado acumulado total: a soma do resultado das posições com custo. A soma é parcial
 * quando alguma posição aplicável ficou sem custo, e a saída diz quantas entraram.
 */
export function summarizeCosts(results: readonly PositionCost[]): CostSummary {
  const applicable = results.filter((r) => r.status !== 'nao_se_aplica');
  const priced = applicable.filter((r) => r.accumulatedResult !== null);
  return {
    total: priced.reduce((sum, r) => sum + (r.accumulatedResult as number), 0),
    withCost: priced.length,
    applicable: applicable.length,
    complete: priced.length === applicable.length,
  };
}
