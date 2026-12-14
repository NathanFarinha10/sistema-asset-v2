/**
 * O quadro de boletas (Operação › Trading › Boletas): função pura que diz, de cada boleta do
 * livro, se ela já liquidou e se uma operação da esteira a explica. Versão 1.0.0 (ADR 0008).
 *
 * - **A boleta nasce no livro** (Backoffice › Livro de transações); aqui ela só é lida. Quem
 *   executa a operação é a boleta ligada na conferência da esteira.
 * - **Compra e venda sem operação** é o controle "boleta sem operação" (regra de dado 1: operação
 *   nasce de boleta ou de evento, e a boleta sem pedido é uma quebra a investigar).
 * - **Aplicação e resgate de cotista** não passam pela esteira: ficam "fora da esteira", sem alerta.
 * - **Liquidação** vem da data: o livro já moveu o caixa quando a data de liquidação chegou. O
 *   sistema não guarda uma confirmação à parte (a nota de corretagem é o documento da boleta).
 */

export const BOARD_KINDS = ['compra', 'venda', 'aplicacao', 'resgate'] as const;
export type BoardKind = (typeof BOARD_KINDS)[number];

export const BOARD_KIND_LABELS: Record<BoardKind, string> = {
  compra: 'Compra',
  venda: 'Venda',
  aplicacao: 'Aplicação',
  resgate: 'Resgate',
};

export type SettlementState = 'liquidada' | 'a_liquidar';

export const SETTLEMENT_LABELS: Record<SettlementState, string> = {
  liquidada: 'Liquidada',
  a_liquidar: 'A liquidar',
};

export const LINK_STATES = ['ligada', 'sem_operacao', 'fora_da_esteira', 'estornada'] as const;
export type LinkState = (typeof LINK_STATES)[number];

export const LINK_LABELS: Record<LinkState, string> = {
  ligada: 'Ligada a uma operação',
  sem_operacao: 'Sem operação',
  fora_da_esteira: 'Fora da esteira',
  estornada: 'Estornada',
};

export interface BoardLeg {
  account: string;
  quantity: number | null;
  amount: number;
}

export interface BoardEntry {
  kind: BoardKind;
  settlementDate: string;
  reversed: boolean;
  operationId: string | null;
  legs: BoardLeg[];
}

/** Liquidada quando a data de liquidação já chegou (hoje conta); depois disso, a liquidar. */
export function settlementState(settlementDate: string, today: string): SettlementState {
  return settlementDate <= today ? 'liquidada' : 'a_liquidar';
}

export function linkState(entry: Pick<BoardEntry, 'kind' | 'reversed' | 'operationId'>): LinkState {
  if (entry.reversed) return 'estornada';
  if (entry.kind === 'aplicacao' || entry.kind === 'resgate') return 'fora_da_esteira';
  return entry.operationId ? 'ligada' : 'sem_operacao';
}

const MONEY_ACCOUNTS = new Set(['caixa', 'a_pagar', 'a_receber']);
const QUANTITY_ACCOUNTS = new Set(['ativo', 'cotas']);

/**
 * A quantidade (do ativo ou das cotas) e o valor líquido da boleta, sempre positivos: o que
 * entra ou sai do caixa, com os custos (compra soma, venda desconta).
 */
export function boletaAmounts(legs: BoardLeg[]): {
  quantity: number | null;
  amount: number | null;
} {
  const quantityLeg = legs.find(
    (leg) => QUANTITY_ACCOUNTS.has(leg.account) && leg.quantity !== null,
  );
  const moneyLeg = legs.find((leg) => MONEY_ACCOUNTS.has(leg.account));
  return {
    quantity: quantityLeg?.quantity == null ? null : Math.abs(quantityLeg.quantity),
    amount: moneyLeg ? Math.abs(moneyLeg.amount) : null,
  };
}

export interface BoardSummary {
  /** Boletas vigentes no período (sem as estornadas). */
  total: number;
  /** Compra ou venda vigente que nenhuma operação da esteira explica. */
  withoutOperation: number;
  /** Vigentes com a liquidação ainda por vir. */
  toSettle: number;
  reversed: number;
}

export function boardSummary(
  items: { link: LinkState; settlement: SettlementState }[],
): BoardSummary {
  const live = items.filter((item) => item.link !== 'estornada');
  return {
    total: live.length,
    withoutOperation: live.filter((item) => item.link === 'sem_operacao').length,
    toSettle: live.filter((item) => item.settlement === 'a_liquidar').length,
    reversed: items.length - live.length,
  };
}
