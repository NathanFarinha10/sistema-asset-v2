/**
 * O livro de transações da gestora (IBOR; ADR 0003 e adendo de 04/11/2026). A carteira é
 * calculada a partir dos lançamentos, nunca digitada nem deduzida de duas fotos.
 *
 * Cada lançamento tem **pernas** sobre as contas do fundo. O PL é
 * `ativo + caixa + a_receber − a_pagar`, e a cota é `PL ÷ cotas`.
 */

export const LEDGER_KINDS = [
  /** Foto do dia de corte, a única permitida (vem da reconstrução). */
  'saldo_inicial',
  'compra',
  'venda',
  /** Passivo: entrada e saída de cotistas. */
  'aplicacao',
  'resgate',
  /** Despesa ou receita apropriada (taxa de administração, auditoria, rendimento a receber). */
  'provisao',
  /** Liquidação de uma provisão em caixa. */
  'liquidacao',
  /** Evento do ativo (juros, amortização, rendimento) ou da classe (distribuição aos cotistas). */
  'evento',
  /** Correção aprovada que não cabe nos outros tipos (substitui a carteira manual). */
  'ajuste',
  /** Anula um lançamento anterior; o certo é lançado de novo. */
  'estorno',
] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

export const LEDGER_ACCOUNTS = ['ativo', 'caixa', 'a_receber', 'a_pagar', 'cotas'] as const;
export type LedgerAccount = (typeof LEDGER_ACCOUNTS)[number];

/**
 * Uma perna: o efeito do lançamento numa conta.
 * - `ativo`: `instrumentId` e `quantity` (com sinal) e `amount` (custo, com sinal).
 * - `caixa`, `a_receber`, `a_pagar`: `amount` com sinal (aumenta ou diminui o saldo da conta).
 * - `cotas`: `quantity` de cotas do fundo, com sinal; `amount` é o valor financeiro.
 */
export interface LedgerLeg {
  account: LedgerAccount;
  instrumentId?: string | null;
  quantity?: number | null;
  amount: number;
}

export interface LedgerEntry {
  id: string;
  fundId: string;
  classId: string;
  kind: LedgerKind;
  /** Quando valeu (data da operação): a vigência. */
  tradeDate: string;
  settlementDate: string | null;
  description: string;
  legs: LedgerLeg[];
  /** No estorno, o lançamento anulado. */
  reversesId: string | null;
  /** Quando o livro passou a saber: o conhecimento. */
  recordedAt: Date;
  recordedBy: string | null;
  /** De onde veio: boleta, evento, reconstrução, ajuste aprovado. */
  source: string;
  reconstruction: boolean;
}

/** O livro num dia: o que o fundo tinha, sem preço. */
export interface Book {
  date: string;
  holdings: Map<string, { quantity: number; cost: number }>;
  cash: number;
  receivables: number;
  payables: number;
  quotas: number;
  /** Lançamentos que entraram (já sem os estornados). */
  entryCount: number;
}

export interface PriceQuote {
  price: number;
  /** Fonte do preço (B3, CVM, administrador, curva, laudo, manual aprovado). */
  source: string;
  date: string;
}
