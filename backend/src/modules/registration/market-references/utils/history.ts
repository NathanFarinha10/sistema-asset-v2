import type { Quote } from '@shared/domain/marketIndex';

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

/** O primeiro dia da janela: `months` meses antes da data; 0 = desde o início da série. */
export function windowStart(date: string, months: number): string {
  if (months <= 0) return '0000-01-01';
  const d = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}
