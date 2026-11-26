import { lastAtOrBefore, sortAsc, type Quote } from '@shared/domain/marketIndex';

import type { FocusLine } from './focus';

/**
 * As séries que a aba Mercado desenha (Dashboard Geral › Mercado). Funções puras sobre os pontos
 * guardados: a tela só desenha o que sai daqui (ADR 0008). Mesma conta do resumo: o acumulado de
 * 12 meses de uma taxa diária é o produto de (1 + taxa) das datas em (data − 1 ano, data], e o de
 * uma inflação mensal é o produto dos 12 meses fechados até o mês.
 */

export interface HistoryPoint {
  data: string;
  valor: number;
}

const sameDayLastYear = (date: string) => `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;

/**
 * Uma série em nível que muda em degraus (a Selic meta): só os pontos em que o valor muda, mais
 * o primeiro e o último. A tela desenha o degrau entre eles.
 */
export function changePoints(quotes: Quote[]): HistoryPoint[] {
  const sorted = [...quotes].sort((a, b) => a.date.localeCompare(b.date));
  const out: HistoryPoint[] = [];
  sorted.forEach((q, index) => {
    const previous = sorted[index - 1];
    const isLast = index === sorted.length - 1;
    if (!previous || previous.value !== q.value || isLast) {
      out.push({ data: q.date, valor: q.value });
    }
  });
  return out;
}

/**
 * O acumulado de 12 meses, em %, de uma taxa diária (CDI), em cada data a partir de `from`. Só
 * entra a data cuja janela de 12 meses a série cobre inteira: o CDI guardado começa em 04/01/2021
 * e o primeiro ponto fechado é o de 04/01/2022, e não um número com a janela pela metade.
 */
export function rollingDaily12m(quotes: Quote[], from: string): HistoryPoint[] {
  const sorted = [...quotes].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0];
  if (!first) return [];
  // Soma acumulada de ln(1 + taxa): o produto de uma janela é a diferença de duas somas.
  const cumulative: number[] = [];
  let total = 0;
  for (const q of sorted) {
    total += Math.log(1 + q.value / 100);
    cumulative.push(total);
  }
  const out: HistoryPoint[] = [];
  let start = -1;
  sorted.forEach((q, index) => {
    if (q.date < from) return;
    const yearAgo = sameDayLastYear(q.date);
    if (first.date > yearAgo) return;
    // O último ponto em ou antes de um ano atrás é a base da janela.
    while (start + 1 < sorted.length && (sorted[start + 1]?.date ?? '9') <= yearAgo) start += 1;
    const base = start >= 0 ? (cumulative[start] ?? 0) : 0;
    out.push({ data: q.date, valor: (Math.exp((cumulative[index] ?? 0) - base) - 1) * 100 });
  });
  return out;
}

const monthIndex = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;

/**
 * O acumulado de 12 meses, em %, de uma inflação mensal (IPCA, IGP-M, INCC), a cada mês a partir
 * de `from`. A data é a do ponto (dia 1º do mês de referência). Mês faltando na janela: sem
 * ponto, e não um acumulado de menos de 12 meses.
 */
export function rollingMonthly12m(quotes: Quote[], from: string): HistoryPoint[] {
  const sorted = [...quotes].sort((a, b) => a.date.localeCompare(b.date));
  const out: HistoryPoint[] = [];
  for (let i = 11; i < sorted.length; i += 1) {
    const q = sorted[i];
    const oldest = sorted[i - 11];
    if (!q || !oldest || q.date < from) continue;
    if (monthIndex(q.date) - monthIndex(oldest.date) !== 11) continue;
    let factor = 1;
    for (let j = i - 11; j <= i; j += 1) factor *= 1 + (sorted[j]?.value ?? 0) / 100;
    out.push({ data: q.date, valor: (factor - 1) * 100 });
  }
  return out;
}

/**
 * As projeções do Focus de um indicador como pontos de fim de ano, até `lastYear`. `monthly`
 * alinha o ponto ao dia 1º de dezembro (a inflação mensal, cuja data de referência é o dia 1º);
 * sem ele, vale 31 de dezembro (a Selic de fim de ano).
 */
export function focusYearEnd(
  line: FocusLine | undefined,
  lastYear: number,
  monthly: boolean,
): HistoryPoint[] {
  if (!line) return [];
  return line.years
    .filter((y) => y.year <= lastYear)
    .map((y) => ({ data: `${y.year}-12-${monthly ? '01' : '31'}`, valor: y.median }));
}

/* ------------------------------------ juro real ------------------------------------ */

/** A fração do ano já decorrida numa data (0 em 1º de janeiro, até quase 1 em 31 de dezembro). */
function yearFraction(date: string): number {
  const year = Number(date.slice(0, 4));
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const at = Date.UTC(year, Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  return (at - start) / (end - start);
}

/**
 * O IPCA esperado para os 12 meses à frente (%), a partir das medianas do Focus para o ano da data
 * e para o seguinte. O Focus projeta anos de calendário; os próximos 12 meses misturam os dois na
 * proporção do que falta do ano, em composição: (1 + ano)^(1 − f) × (1 + ano seguinte)^f − 1.
 */
export function expectedInflation12m(date: string, thisYear: number, nextYear: number): number {
  const f = yearFraction(date);
  return ((1 + thisYear / 100) ** (1 - f) * (1 + nextYear / 100) ** f - 1) * 100;
}

/** O juro real (%) de uma taxa nominal e uma inflação, ambas em % ao ano: (1 + i) ÷ (1 + π) − 1. */
export const realRate = (nominalPct: number, inflationPct: number): number =>
  ((1 + nominalPct / 100) / (1 + inflationPct / 100) - 1) * 100;

export interface ExpectedRealRate {
  /** Juro real esperado, em % a.a. */
  real: number;
  /** O IPCA esperado para os 12 meses à frente, em %. */
  inflation: number;
}

/**
 * O juro real esperado numa data: a Selic meta contra o IPCA que o Focus projeta para os próximos
 * 12 meses. Nulo sem a Selic meta ou sem a mediana de um dos dois anos.
 */
export function expectedRealRate(
  date: string,
  selicTarget: number | null,
  ipcaThisYear: number | null,
  ipcaNextYear: number | null,
): ExpectedRealRate | null {
  if (selicTarget === null || ipcaThisYear === null || ipcaNextYear === null) return null;
  const inflation = expectedInflation12m(date, ipcaThisYear, ipcaNextYear);
  return { real: realRate(selicTarget, inflation), inflation };
}

export interface FocusSurveyRow {
  surveyDate: string;
  referenceYear: number;
  median: number;
}

/** As medianas de uma pesquisa por ano de referência: a entrada do juro real esperado. */
export function surveyYears(rows: FocusSurveyRow[], surveyDate: string): Map<number, number> {
  return new Map(
    rows.filter((r) => r.surveyDate === surveyDate).map((r) => [r.referenceYear, r.median]),
  );
}

/**
 * O juro real esperado numa pesquisa do Focus: a Selic meta vigente no dia dela contra o IPCA
 * esperado daquela pesquisa (ano corrente e seguinte). Traz também a Selic usada. É a conta de
 * toda a tela: a série e o número do topo passam por aqui.
 */
export function expectedRealRateAt(
  selicTarget: Quote[],
  years: Map<number, number>,
  surveyDate: string,
): (ExpectedRealRate & { selic: number }) | null {
  const selic = lastAtOrBefore(sortAsc(selicTarget), surveyDate)?.value ?? null;
  const year = Number(surveyDate.slice(0, 4));
  const rate = expectedRealRate(
    surveyDate,
    selic,
    years.get(year) ?? null,
    years.get(year + 1) ?? null,
  );
  return rate && selic !== null ? { ...rate, selic } : null;
}

/**
 * O juro real esperado a cada pesquisa do Focus a partir de `from`: a Selic meta vigente no dia da
 * pesquisa contra o IPCA esperado daquela pesquisa. A pesquisa sem o ano corrente e o seguinte, ou
 * sem Selic meta até o dia, não gera ponto.
 */
export function expectedRealRateSeries(
  selicTarget: Quote[],
  ipcaSurveys: FocusSurveyRow[],
  from: string,
): HistoryPoint[] {
  const selic = sortAsc(selicTarget);
  const bySurvey = new Map<string, Map<number, number>>();
  for (const row of ipcaSurveys) {
    const years = bySurvey.get(row.surveyDate) ?? new Map<number, number>();
    years.set(row.referenceYear, row.median);
    bySurvey.set(row.surveyDate, years);
  }
  return [...bySurvey.keys()]
    .filter((date) => date >= from)
    .sort()
    .flatMap((date) => {
      const rate = expectedRealRateAt(selic, bySurvey.get(date) ?? new Map(), date);
      return rate ? [{ data: date, valor: rate.real }] : [];
    });
}

/**
 * O juro real realizado a cada mês: o CDI acumulado em 12 meses (no último dia com CDI do mês)
 * contra o IPCA acumulado em 12 meses do mesmo mês. A data é a do último CDI do mês. Mês sem um dos
 * dois não gera ponto.
 */
export function realizedRealRate(cdi12m: HistoryPoint[], ipca12m: HistoryPoint[]): HistoryPoint[] {
  const lastCdiOfMonth = new Map<string, HistoryPoint>();
  for (const point of [...cdi12m].sort((a, b) => a.data.localeCompare(b.data))) {
    lastCdiOfMonth.set(point.data.slice(0, 7), point);
  }
  return [...ipca12m]
    .sort((a, b) => a.data.localeCompare(b.data))
    .flatMap((ipca) => {
      const cdi = lastCdiOfMonth.get(ipca.data.slice(0, 7));
      return cdi ? [{ data: cdi.data, valor: realRate(cdi.valor, ipca.valor) }] : [];
    });
}

/** O primeiro dia da janela: `months` meses antes da data; 0 = desde o início da série. */
export function windowStart(date: string, months: number): string {
  if (months <= 0) return '0000-01-01';
  const d = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}
