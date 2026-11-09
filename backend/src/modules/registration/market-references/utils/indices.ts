import { businessDaysBetween } from '@shared/domain/calendar';

import type { SeriesKind } from './catalog';

/**
 * Cálculos sobre as séries (portados de `market-helpers` do sistema anterior; o pacote avisou
 * que `indexReturn` não tinha teste, e os testes nasceram aqui). Puro.
 */

export interface Quote {
  /** AAAA-MM-DD. */
  date: string;
  value: number;
}

const sortAsc = (quotes: Quote[]) => [...quotes].sort((a, b) => a.date.localeCompare(b.date));

function lastAtOrBefore(sorted: Quote[], target: string): Quote | null {
  let found: Quote | null = null;
  for (const q of sorted) {
    if (q.date <= target) found = q;
    else break;
  }
  return found;
}

const daysInMonth = (ym: string): number =>
  new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();

/**
 * Nível acumulado (base 1) de uma inflação mensal numa data. O BCB carimba a variação do mês
 * no dia 1º; o mês corrente entra pro rata die, (1 + r)^(dia ÷ dias do mês), para a curva não
 * dar um degrau no dia 1º (regra 14 do pacote).
 */
function inflationLevelAt(sorted: Quote[], date: string): number {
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

/**
 * O benchmark só se compara onde a série existe (regra 15): a janela começa no maior entre o
 * início pedido e o primeiro ponto da série. Nula quando a série começa depois do fim.
 */
export function comparableWindow(quotes: Quote[], from: string, to: string) {
  const first = sortAsc(quotes)[0];
  if (!first || first.date > to) return null;
  return { from: first.date > from ? first.date : from, to };
}

/** Taxa diária (% a.d.) anualizada em base 252: ((1 + d)^252 − 1), em % a.a. */
export const annualizeDaily = (dailyPct: number): number =>
  (Math.pow(1 + dailyPct / 100, 252) - 1) * 100;

/**
 * A série está atrasada? A diária publica no dia útil seguinte: atrasa com mais de 2 dias úteis
 * sem ponto novo. A mensal sai até o meio do mês seguinte: atrasa quando o último mês é anterior
 * ao penúltimo (passado o dia 15) ou ao antepenúltimo.
 */
export function isStale(kind: SeriesKind, lastDate: string | null, today: string): boolean {
  if (!lastDate) return true;
  if (kind === 'inflacao_mensal') {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - (Number(today.slice(8, 10)) > 15 ? 1 : 2));
    return lastDate.slice(0, 7) < d.toISOString().slice(0, 7);
  }
  return businessDaysBetween(lastDate, today) > 2;
}

export interface SeriesSummary {
  last: Quote | null;
  previous: Quote | null;
  /** Taxa diária: o último ponto em % a.a. (base 252). */
  annualized: number | null;
  /** Nível: variação contra o ponto anterior (fração; em pontos percentuais se for taxa). */
  change: number | null;
  /** As variações do nível estão em pontos percentuais (série de juros, como a Selic meta). */
  inPoints: boolean;
  /** Inflação mensal: acumulado de 12 meses (fração); taxa diária: 12 meses (fração). */
  twelveMonths: number | null;
  /** Acumulado no ano (fração), menos para nível. */
  yearToDate: number | null;
}

/**
 * O resumo de uma série na data: o último ponto e as medidas do tipo dela. Uma taxa em nível
 * (
atePoints) varia em pontos percentuais, não em %: razão entre duas taxas não diz nada.
 */
export function summarize(
  kind: SeriesKind,
  quotes: Quote[],
  asOf: string,
  ratePoints = false,
): SeriesSummary {
  const sorted = sortAsc(quotes).filter((q) => q.date <= asOf);
  const last = sorted[sorted.length - 1] ?? null;
  const previous = sorted.length >= 2 ? sorted[sorted.length - 2] : null;
  if (!last) {
    return {
      last,
      previous,
      annualized: null,
      change: null,
      inPoints: false,
      twelveMonths: null,
      yearToDate: null,
    };
  }
  const yearAgo = `${Number(last.date.slice(0, 4)) - 1}${last.date.slice(4)}`;
  const yearStart = `${Number(last.date.slice(0, 4)) - 1}-12-31`;
  if (kind === 'indice_nivel' && ratePoints) {
    const yearAgoQuote = lastAtOrBefore(sorted, yearAgo);
    return {
      last,
      previous,
      annualized: null,
      change: previous ? last.value - previous.value : null,
      inPoints: true,
      twelveMonths: yearAgoQuote ? last.value - yearAgoQuote.value : null,
      yearToDate: null,
    };
  }
  if (kind === 'indice_nivel') {
    return {
      last,
      previous,
      annualized: null,
      change: previous && previous.value !== 0 ? last.value / previous.value - 1 : null,
      inPoints: false,
      twelveMonths: indexReturn(kind, sorted, yearAgo, last.date),
      yearToDate: null,
    };
  }
  if (kind === 'inflacao_mensal') {
    // Os 12 meses fechados até o último mês publicado (o mês inteiro).
    const end = `${last.date.slice(0, 7)}-${String(daysInMonth(last.date.slice(0, 7))).padStart(2, '0')}`;
    const startMonth = new Date(`${last.date.slice(0, 7)}-01T00:00:00Z`);
    startMonth.setUTCMonth(startMonth.getUTCMonth() - 12);
    const startYm = startMonth.toISOString().slice(0, 7);
    const start = `${startYm}-${String(daysInMonth(startYm)).padStart(2, '0')}`;
    return {
      last,
      previous,
      annualized: null,
      change: null,
      inPoints: false,
      twelveMonths: indexReturn(kind, sorted, start, end),
      yearToDate: indexReturn(kind, sorted, yearStart, end),
    };
  }
  return {
    last,
    previous,
    annualized: annualizeDaily(last.value),
    change: null,
    inPoints: false,
    twelveMonths: indexReturn(kind, sorted, yearAgo, last.date),
    yearToDate: indexReturn(kind, sorted, yearStart, last.date),
  };
}
