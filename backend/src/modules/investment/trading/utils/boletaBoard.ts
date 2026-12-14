/**
 * O quadro de boletas (Operação › Trading › Boletas): função pura que diz, de cada boleta, se ela
 * já liquidou e se uma operação da esteira a explica. Versão 2.0.0 (ADR 0008; o livro de
 * transações saiu do sistema em 14/12/2026, e a boleta é a tabela de boletas).
 *
 * - **A boleta é um registro** (do que se pretendia ou fez): ela não move carteira nem caixa. Aqui
 *   só é lida. Quem executa a operação é a boleta ligada na conferência da esteira.
 * - **Compra e venda sem operação** é o controle "boleta sem operação" (regra de dado 1: operação
 *   nasce de boleta ou de evento, e a boleta sem pedido é uma quebra a investigar).
 * - **Liquidação** vem da data: a boleta liquida quando a data de liquidação chega (sem data, vale
 *   a data da operação). O sistema não guarda uma confirmação à parte.
 * - **Cancelada** fica no quadro, à parte, e não pesa nos alertas.
 */

export const BOARD_KINDS = ['compra', 'venda'] as const;
export type BoardKind = (typeof BOARD_KINDS)[number];

export const BOARD_KIND_LABELS: Record<BoardKind, string> = {
  compra: 'Compra',
  venda: 'Venda',
};

export type SettlementState = 'liquidada' | 'a_liquidar';

export const SETTLEMENT_LABELS: Record<SettlementState, string> = {
  liquidada: 'Liquidada',
  a_liquidar: 'A liquidar',
};

export const LINK_STATES = ['ligada', 'sem_operacao', 'cancelada'] as const;
export type LinkState = (typeof LINK_STATES)[number];

export const LINK_LABELS: Record<LinkState, string> = {
  ligada: 'Ligada a uma operação',
  sem_operacao: 'Sem operação',
  cancelada: 'Cancelada',
};

export interface BoardEntry {
  cancelled: boolean;
  operationId: string | null;
}

/** Liquidada quando a data de liquidação já chegou (hoje conta); depois disso, a liquidar. */
export function settlementState(settlementDate: string, today: string): SettlementState {
  return settlementDate <= today ? 'liquidada' : 'a_liquidar';
}

export function linkState(entry: BoardEntry): LinkState {
  if (entry.cancelled) return 'cancelada';
  return entry.operationId ? 'ligada' : 'sem_operacao';
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

/**
 * Os valores da boleta, direto dos campos dela: a quantidade, o valor bruto (quantidade × preço) e
 * o líquido com os custos (a compra soma os custos, a venda desconta). Sempre em centavos.
 */
export function boletaAmounts(input: {
  kind: BoardKind;
  quantity: number;
  unitPrice: number;
  costs: number;
}): { quantity: number; grossAmount: number; netAmount: number } {
  const gross = input.quantity * input.unitPrice;
  const net = input.kind === 'compra' ? gross + input.costs : gross - input.costs;
  return { quantity: input.quantity, grossAmount: round2(gross), netAmount: round2(net) };
}

export interface BoardSummary {
  /** Boletas vigentes no período (sem as canceladas). */
  total: number;
  /** Compra ou venda vigente que nenhuma operação da esteira explica. */
  withoutOperation: number;
  /** Vigentes com a liquidação ainda por vir. */
  toSettle: number;
  cancelled: number;
}

export function boardSummary(
  items: { link: LinkState; settlement: SettlementState }[],
): BoardSummary {
  const live = items.filter((item) => item.link !== 'cancelada');
  return {
    total: live.length,
    withoutOperation: live.filter((item) => item.link === 'sem_operacao').length,
    toSettle: live.filter((item) => item.settlement === 'a_liquidar').length,
    cancelled: items.length - live.length,
  };
}
