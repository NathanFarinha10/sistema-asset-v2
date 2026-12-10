/**
 * Despesas e custos do imóvel (pacote real-estate-assets, seção 1.4, e pedido do usuário de
 * 10/12/2026). Função pura: dos fatos `lancamento` do imóvel deriva os lançamentos e o fluxo de
 * caixa realizado, e confere cada lançamento antes de ele virar fato.
 *
 * O que muda em relação ao sistema anterior: o lançamento é um fato que só se acrescenta (corrigir
 * é estornar e lançar de novo, nunca editar nem apagar); o valor é decimal positivo e o sinal vem
 * do tipo; a data é a em que o dinheiro se moveu, não a do cadastro. A projeção "inventada" do
 * dashboard antigo e as listas de premissa (despesas recorrentes, débitos) não vieram.
 */

import type { Check, StoredEvent } from './realEstateFlow';

export const LEDGER_VERSION = '1.0.0';

/** Despesa se repete enquanto o imóvel está na carteira; custo é gasto pontual; receita entra. */
export const LEDGER_KINDS = ['despesa', 'custo', 'receita'] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

export const LEDGER_KIND_LABELS: Record<LedgerKind, string> = {
  despesa: 'Despesa',
  custo: 'Custo',
  receita: 'Receita',
};

const isoDay = /^\d{4}-\d{2}-\d{2}$/;

const text = (data: Record<string, unknown>, key: string): string | null => {
  const value = data[key];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
};

export interface LedgerEntry {
  eventId: string;
  date: string;
  kind: LedgerKind;
  category: string | null;
  description: string;
  /** Sempre positivo; o sinal vem do tipo. */
  amount: number;
  note: string | null;
  recordedAt: string;
  recordedBy: string | null;
  /** Estornado: continua listado, mas fica fora do fluxo. */
  reversed: boolean;
  reversalReason: string | null;
}

/**
 * Os lançamentos do imóvel, o mais recente primeiro (pela data, depois pelo registro). Os
 * estornados continuam na lista, marcados.
 */
export function deriveLedger(events: StoredEvent[]): LedgerEntry[] {
  const reversal = new Map(
    events.flatMap((e) => (e.reversesId ? [[e.reversesId, e] as const] : [])),
  );
  const entries: LedgerEntry[] = [];
  for (const event of events) {
    if (event.kind !== 'lancamento' || !event.occurredOn) continue;
    const kind = text(event.data, 'tipo') as LedgerKind | null;
    const amount = event.data.valor;
    if (!kind || !LEDGER_KINDS.includes(kind) || typeof amount !== 'number') continue;
    const reversed = reversal.get(event.id) ?? null;
    entries.push({
      eventId: event.id,
      date: event.occurredOn,
      kind,
      category: text(event.data, 'categoria'),
      description: text(event.data, 'descricao') ?? '—',
      amount,
      note: text(event.data, 'nota'),
      recordedAt: event.recordedAt,
      recordedBy: event.recordedBy,
      reversed: reversed !== null,
      reversalReason: reversed ? text(reversed.data, 'motivo') : null,
    });
  }
  return entries.sort(
    (a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt),
  );
}

/** Confere o lançamento antes de ele virar fato: realizado, com data que não é futura e valor. */
export function checkLedgerEntry(
  input: { date: string; kind: string; amount: number; description: string },
  today: string,
): Check {
  if (!LEDGER_KINDS.includes(input.kind as LedgerKind)) {
    return {
      ok: false,
      code: 'TIPO_INVALIDO',
      message: 'O tipo do lançamento é despesa, custo ou receita.',
    };
  }
  if (input.description.trim() === '') {
    return { ok: false, code: 'DESCRICAO_OBRIGATORIA', message: 'Descreva o lançamento.' };
  }
  if (!Number.isFinite(input.amount) || !(input.amount > 0)) {
    return {
      ok: false,
      code: 'VALOR_INVALIDO',
      message: 'O valor tem de ser maior que zero; o tipo diz se entra ou sai.',
    };
  }
  if (!isoDay.test(input.date) || input.date > today) {
    return {
      ok: false,
      code: 'DATA_INVALIDA',
      message: 'A data é a de quando o valor foi pago ou recebido, e não pode ser futura.',
    };
  }
  return { ok: true };
}

export interface CashflowMonth {
  /** AAAA-MM. */
  month: string;
  receitas: number;
  despesas: number;
  custos: number;
  /** receitas − (despesas + custos). */
  balance: number;
  accumulated: number;
}

export interface CashflowSummary {
  months: CashflowMonth[];
  totalReceitas: number;
  totalDespesas: number;
  totalCustos: number;
  balance: number;
  /** (despesas + custos) ÷ meses entre o primeiro e o último lançamento, ambos contados. */
  averageMonthlyOutflow: number;
  byCategory: { category: string; kind: LedgerKind; total: number }[];
  first: string | null;
  last: string | null;
}

const EMPTY: CashflowSummary = {
  months: [],
  totalReceitas: 0,
  totalDespesas: 0,
  totalCustos: 0,
  balance: 0,
  averageMonthlyOutflow: 0,
  byCategory: [],
  first: null,
  last: null,
};

/** Soma em centavos: o fluxo é dinheiro, e a soma de decimais em ponto flutuante deriva. */
const cents = (value: number) => Math.round(value * 100);

/**
 * O fluxo de caixa realizado por mês, dos lançamentos que valem (sem os estornados). Os meses sem
 * lançamento entre o primeiro e o último aparecem zerados: sem isso o acumulado salta e a saída
 * média mente sobre o ritmo do gasto.
 */
export function cashflow(entries: LedgerEntry[]): CashflowSummary {
  const live = entries.filter((e) => !e.reversed);
  if (live.length === 0) return EMPTY;

  const byMonth = new Map<string, { receitas: number; despesas: number; custos: number }>();
  const byCategory = new Map<string, { category: string; kind: LedgerKind; total: number }>();
  for (const entry of live) {
    const month = entry.date.slice(0, 7);
    const current = byMonth.get(month) ?? { receitas: 0, despesas: 0, custos: 0 };
    const value = cents(entry.amount);
    if (entry.kind === 'receita') current.receitas += value;
    else if (entry.kind === 'custo') current.custos += value;
    else current.despesas += value;
    byMonth.set(month, current);

    const category = entry.category ?? 'Sem categoria';
    const key = `${entry.kind}|${category}`;
    const total = byCategory.get(key) ?? { category, kind: entry.kind, total: 0 };
    total.total += value;
    byCategory.set(key, total);
  }

  const keys = [...byMonth.keys()].sort();
  const first = keys[0];
  const last = keys[keys.length - 1];
  const months: CashflowMonth[] = [];
  let accumulated = 0;
  let [year, month] = first.split('-').map(Number);
  const [lastYear, lastMonth] = last.split('-').map(Number);
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    const value = byMonth.get(key) ?? { receitas: 0, despesas: 0, custos: 0 };
    const balance = value.receitas - value.despesas - value.custos;
    accumulated += balance;
    months.push({
      month: key,
      receitas: value.receitas / 100,
      despesas: value.despesas / 100,
      custos: value.custos / 100,
      balance: balance / 100,
      accumulated: accumulated / 100,
    });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }

  const sum = (pick: (m: { receitas: number; despesas: number; custos: number }) => number) =>
    [...byMonth.values()].reduce((total, m) => total + pick(m), 0);
  const receitas = sum((m) => m.receitas);
  const despesas = sum((m) => m.despesas);
  const custos = sum((m) => m.custos);
  return {
    months,
    totalReceitas: receitas / 100,
    totalDespesas: despesas / 100,
    totalCustos: custos / 100,
    balance: (receitas - despesas - custos) / 100,
    averageMonthlyOutflow: Math.round((despesas + custos) / months.length) / 100,
    byCategory: [...byCategory.values()]
      .map((c) => ({ ...c, total: c.total / 100 }))
      .sort((a, b) => b.total - a.total),
    first,
    last,
  };
}
