/**
 * O retorno de uma série de mercado entre duas datas (portado de `market-helpers` do sistema
 * anterior, pacote dashboard-geral; os testes nasceram na plataforma nova). Promovido a
 * `shared/` porque o Mercado e o motor de performance usam a mesma conta. Puro.
 */

export const SERIES_KINDS = ['taxa_diaria', 'inflacao_mensal', 'indice_nivel'] as const;
export type SeriesKind = (typeof SERIES_KINDS)[number];

export interface Quote {
  /** AAAA-MM-DD. */
  date: string;
  value: number;
}

export const sortAsc = (quotes: Quote[]) =>
  [...quotes].sort((a, b) => a.date.localeCompare(b.date));

export function lastAtOrBefore(sorted: Quote[], target: string): Quote | null {
  let found: Quote | null = null;
  for (const q of sorted) {
    if (q.date <= target) found = q;
    else break;
  }
  return found;
}

export const daysInMonth = (ym: string): number =>
  new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();

/**
 * Nível acumulado (base 1) de uma inflação mensal numa data. O BCB carimba a variação do mês
 * no dia 1º; o mês corrente entra pro rata die, (1 + r)^(dia ÷ dias do mês), para a curva não
 * dar um degrau no dia 1º (regra 14 do pacote dashboard-geral).
 */
export function inflationLevelAt(sorted: Quote[], date: string): number {
  const ym = date.slice(0, 7);
  const day = Number(date.slice(8, 10));
  let level = 1;
  for (const q of sorted) {
    const qym = q.date.slice(0, 7);
    if (qym > ym) break;
    const r = 1 + q.value / 100;
    level *= qym === ym ? Math.pow(r, Math.min(1, day / daysInMonth(qym))) : r;
  }
  return level;
}

/**
 * Retorno (fração) de uma série entre duas datas, pelo tipo:
 * - nível: razão entre as cotações em ou antes de cada data;
 * - inflação mensal: razão entre os níveis acumulados, com o mês corrente pro rata die;
 * - taxa diária: produto de (1 + taxa) das datas em (from, to].
 */
export function indexReturn(kind: SeriesKind, quotes: Quote[], from: string, to: string): number {
  const sorted = sortAsc(quotes);
  if (kind === 'indice_nivel') {
    const a = lastAtOrBefore(sorted, from);
    const b = lastAtOrBefore(sorted, to);
    if (!a || !b || a.value === 0) return 0;
    return b.value / a.value - 1;
  }
  if (kind === 'inflacao_mensal') {
    const a = inflationLevelAt(sorted, from);
    return a === 0 ? 0 : inflationLevelAt(sorted, to) / a - 1;
  }
  let factor = 1;
  for (const q of sorted) {
    if (q.date > from && q.date <= to) factor *= 1 + q.value / 100;
  }
  return factor - 1;
}

export interface QuoteCorrection {
  date: string;
  value: number;
  /** Instante em que a correção passou a valer (ISO). */
  appliedAt: string;
}

/** Os pontos como valem: o da fonte, ou a correção mais recente da data. Em ordem de data. */
export function applyCorrections(quotes: Quote[], corrections: QuoteCorrection[]): Quote[] {
  const byDate = new Map(quotes.map((q) => [q.date, q.value]));
  const ordered = [...corrections].sort((a, b) => a.appliedAt.localeCompare(b.appliedAt));
  for (const c of ordered) byDate.set(c.date, c.value);
  return [...byDate.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
