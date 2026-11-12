import { businessDaysBetween } from '@shared/domain/calendar';

import {
  daysInMonth,
  indexReturn,
  lastAtOrBefore,
  sortAsc,
  type Quote,
  type SeriesKind,
} from '@shared/domain/marketIndex';

/**
 * Cálculos sobre as séries (portados de `market-helpers` do sistema anterior). O retorno de
 * índice (`indexReturn`) mora em `shared/domain/marketIndex`, porque o motor de performance usa
 * a mesma conta. Puro.
 */
export { indexReturn, type Quote };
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
