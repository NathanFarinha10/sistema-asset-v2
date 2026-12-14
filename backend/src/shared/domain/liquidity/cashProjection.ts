import type { RedemptionKind, RedemptionStatus } from './policy';

/**
 * A projeção do caixa do passivo (pacote controle, `resgates-helpers`, com os 24 testes).
 * Puro. A pergunta é sempre a mesma: partindo do caixa de hoje, o saldo aguenta a fila até a
 * última liquidação? A escada é ordenada pela data de liquidação: a cotização define o valor, a
 * liquidação define o dia em que o dinheiro sai (regra 7).
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const nz = (v: number | null | undefined): number =>
  v === null || v === undefined || !Number.isFinite(v) ? 0 : v;

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2026-09" → "set/26", como na planilha do passivo. */
export function monthLabel(ym: string): string {
  const [year, month] = ym.split('-');
  return `${MONTHS[Number(month) - 1] ?? month}/${year.slice(2)}`;
}

/** Soma dias corridos a uma data. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Financeiro estimado de um resgate total: cotas × cota da última carteira. */
export function estimateFromQuotas(
  quotas: number | null | undefined,
  quotaValue: number | null | undefined,
): number | null {
  const q = nz(quotas);
  const value = nz(quotaValue);
  return q > 0 && value > 0 ? Math.round(q * value * 100) / 100 : null;
}

export interface QueueItem {
  id: string;
  kind: RedemptionKind;
  clientName: string;
  settlementDate: string;
  amount: number;
  status: RedemptionStatus;
}

/** O lançamento de captação (Carteira › Movimentações) que ainda vai liquidar. */
export interface PendingFlow {
  id: string;
  /** `resgate` ou `aporte`. */
  kind: string;
  label: string | null;
  offering: string | null;
  /** A data de liquidação. */
  date: string;
  amount: number;
}

/**
 * A fila da análise de liquidez nasce da captação lançada: resgate tira caixa, aporte põe. O que
 * está lançado e não anulado ainda vai liquidar, então vale como `previsto`.
 */
export function queueItemOfFlow(flow: PendingFlow): QueueItem {
  const redemption = flow.kind === 'resgate';
  return {
    id: flow.id,
    kind: redemption ? 'resgate' : 'entrada',
    clientName: flow.label ?? (redemption ? 'Resgate' : (flow.offering ?? 'Aporte')),
    settlementDate: flow.date,
    amount: flow.amount,
    status: 'previsto',
  };
}

export interface LadderRow {
  id: string;
  date: string;
  label: string;
  movement: number;
  balance: number;
  kind: RedemptionKind | 'abertura';
  /** Liquidação vencida e ainda prevista (regra 9). */
  overdue: boolean;
}

export interface MonthRow {
  month: string;
  label: string;
  redemptions: number;
  inflows: number;
  balance: number;
}

export interface CashProjection {
  openingCash: number;
  netAssets: number;
  rows: LadderRow[];
  months: MonthRow[];
  totalRedemptions: number;
  totalInflows: number;
  finalBalance: number;
  minimum: number;
  minimumDate: string | null;
  minimumPctNetAssets: number;
  policyPct: number;
  policyValue: number;
  /** Mínimo − política. Negativo = fura o colchão de caixa. */
  cashLimit: number;
  ruptureDate: string | null;
  queuedRedemptions: number;
  queuedInflows: number;
  overdue: number;
}

export function projectCash(input: {
  openingCash: number;
  netAssets: number;
  items: QueueItem[];
  /** "Considerar o plano de ação": desligado, as entradas previstas ficam de fora. */
  considerPlan: boolean;
  /** Caixa mínimo, em % do PL. */
  minCashPct: number;
  today: string;
}): CashProjection {
  const { openingCash, netAssets, considerPlan, minCashPct, today } = input;
  // Só entra o previsto: liquidado já saiu do caixa de hoje, cancelado nunca vai sair (regra 8).
  const queued = input.items
    .filter((r) => r.status === 'previsto' && ISO.test(r.settlementDate))
    .filter((r) => (r.kind === 'entrada' ? considerPlan : true))
    .sort(
      (a, b) =>
        a.settlementDate.localeCompare(b.settlementDate) ||
        a.clientName.localeCompare(b.clientName, 'pt-BR'),
    );

  const rows: LadderRow[] = [
    {
      id: 'abertura',
      date: today,
      label: 'Caixa de hoje',
      movement: 0,
      balance: openingCash,
      kind: 'abertura',
      overdue: false,
    },
  ];
  let balance = openingCash;
  let totalRedemptions = 0;
  let totalInflows = 0;
  let overdue = 0;
  for (const r of queued) {
    const value = Math.abs(nz(r.amount));
    const movement = r.kind === 'entrada' ? value : -value;
    balance += movement;
    if (movement < 0) totalRedemptions += movement;
    else totalInflows += movement;
    const late = r.settlementDate < today;
    if (late) overdue += 1;
    rows.push({
      id: r.id,
      date: r.settlementDate,
      label: r.clientName,
      movement,
      balance,
      kind: r.kind,
      overdue: late,
    });
  }

  // O mínimo inclui a abertura: o fundo já abaixo da política não parece folgado (regra 11).
  let minimum = rows[0].balance;
  let minimumDate: string | null = rows[0].date;
  let ruptureDate: string | null = null;
  for (const row of rows) {
    if (row.balance < minimum) {
      minimum = row.balance;
      minimumDate = row.date;
    }
    if (ruptureDate === null && row.balance < 0) ruptureDate = row.date;
  }
  const policyValue = (nz(minCashPct) / 100) * Math.max(0, nz(netAssets));

  return {
    openingCash,
    netAssets,
    rows,
    months: monthlySummary(rows, openingCash),
    totalRedemptions,
    totalInflows,
    finalBalance: balance,
    minimum,
    minimumDate,
    minimumPctNetAssets: netAssets ? (minimum / netAssets) * 100 : 0,
    policyPct: nz(minCashPct),
    policyValue,
    cashLimit: minimum - policyValue,
    ruptureDate,
    // Só resgates: a entrada do plano de ação não é fila a provisionar.
    queuedRedemptions: queued.filter((r) => r.kind === 'resgate').length,
    queuedInflows: queued.filter((r) => r.kind === 'entrada').length,
    overdue,
  };
}

/**
 * Mês a mês. O saldo do mês é o da última linha dele, e o mês sem movimento repete o saldo
 * anterior em vez de sumir da série.
 */
function monthlySummary(rows: LadderRow[], openingCash: number): MonthRow[] {
  const movements = rows.filter((r) => r.kind !== 'abertura');
  if (movements.length === 0) return [];
  const byMonth = new Map<string, { redemptions: number; inflows: number; balance: number }>();
  for (const r of movements) {
    const ym = r.date.slice(0, 7);
    const current = byMonth.get(ym) ?? { redemptions: 0, inflows: 0, balance: openingCash };
    if (r.movement < 0) current.redemptions += r.movement;
    else current.inflows += r.movement;
    current.balance = r.balance;
    byMonth.set(ym, current);
  }
  const keys = [...byMonth.keys()].sort();
  const [y0, m0] = keys[0].split('-').map(Number);
  const [y1, m1] = keys[keys.length - 1].split('-').map(Number);
  const out: MonthRow[] = [];
  let last = openingCash;
  for (let year = y0, month = m0; year < y1 || (year === y1 && month <= m1);) {
    const ym = `${year}-${String(month).padStart(2, '0')}`;
    const value = byMonth.get(ym);
    last = value ? value.balance : last;
    out.push({
      month: ym,
      label: monthLabel(ym),
      redemptions: value?.redemptions ?? 0,
      inflows: value?.inflows ?? 0,
      balance: last,
    });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return out;
}

/** Os resgates previstos que liquidam até `days` dias corridos depois de hoje (para provisionar). */
export function upcoming<T extends QueueItem>(items: T[], today: string, days = 30): T[] {
  const limit = addDays(today, days);
  return items
    .filter((r) => r.status === 'previsto' && r.kind === 'resgate' && r.settlementDate <= limit)
    .sort((a, b) => a.settlementDate.localeCompare(b.settlementDate));
}
