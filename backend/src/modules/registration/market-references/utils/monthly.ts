import type { Quote } from '@shared/domain/marketIndex';

/**
 * A variação mensal dos índices (Dashboard Geral › Mercado › quadro mensal), pura. A inflação já
 * vem mensal do BCB (o ponto do dia 1º é a variação do mês). O CDI vem diário: a variação do mês é
 * o produto de (1 + taxa) dos dias do mês. O mês em andamento do CDI sai marcado como parcial.
 */

export interface MonthlyValue {
  /** AAAA-MM. */
  month: string;
  /** A variação do mês, em %. */
  value: number;
  /** Só o CDI do mês em andamento: faltam dias úteis até o fim do mês. */
  partial: boolean;
  /** O último dia com taxa no mês (CDI); a inflação não tem. */
  lastDate: string | null;
}

export interface YearValue {
  year: number;
  /** O acumulado dos meses do ano que existem, em %. */
  value: number;
  /** Quantos meses entraram na conta. */
  months: number;
  /** Algum mês do ano é parcial. */
  partial: boolean;
}

const sortAsc = (quotes: Quote[]) => [...quotes].sort((a, b) => a.date.localeCompare(b.date));

/** A inflação mensal: cada ponto é a variação do mês dele. */
export function monthlyInflation(quotes: Quote[]): MonthlyValue[] {
  return sortAsc(quotes).map((q) => ({
    month: q.date.slice(0, 7),
    value: q.value,
    partial: false,
    lastDate: null,
  }));
}

const lastDayOfMonth = (month: string) => {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0));
  return d.toISOString().slice(0, 10);
};

/** O último dia útil do mês, pelo calendário que a plataforma usa. */
export function lastBusinessDayOf(month: string, isBusinessDay: (iso: string) => boolean): string {
  let day = lastDayOfMonth(month);
  while (!isBusinessDay(day)) {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    day = d.toISOString().slice(0, 10);
  }
  return day;
}

/**
 * A taxa diária (CDI) como variação mensal: o produto de (1 + taxa) dos dias do mês. Só o último
 * mês da série pode ser parcial (faltam dias úteis); os anteriores valem como completos, porque
 * o calendário da plataforma e o da fonte podem divergir num feriado antigo e marcar mês fechado
 * como aberto.
 */
export function monthlyFromDaily(
  quotes: Quote[],
  isBusinessDay: (iso: string) => boolean,
): MonthlyValue[] {
  const byMonth = new Map<string, { factor: number; lastDate: string }>();
  for (const q of sortAsc(quotes)) {
    const month = q.date.slice(0, 7);
    const current = byMonth.get(month) ?? { factor: 1, lastDate: q.date };
    current.factor *= 1 + q.value / 100;
    current.lastDate = q.date;
    byMonth.set(month, current);
  }
  const months = [...byMonth.keys()].sort();
  const lastMonth = months[months.length - 1];
  return months.map((month) => {
    const entry = byMonth.get(month);
    const lastDate = entry?.lastDate ?? null;
    const partial =
      month === lastMonth &&
      lastDate !== null &&
      lastDate < lastBusinessDayOf(month, isBusinessDay);
    return { month, value: ((entry?.factor ?? 1) - 1) * 100, partial, lastDate };
  });
}

/** O acumulado de cada ano a partir dos meses que existem (no ano corrente, o ano até agora). */
export function yearsFromMonthly(values: MonthlyValue[]): YearValue[] {
  const byYear = new Map<number, { factor: number; months: number; partial: boolean }>();
  for (const v of values) {
    const year = Number(v.month.slice(0, 4));
    const current = byYear.get(year) ?? { factor: 1, months: 0, partial: false };
    current.factor *= 1 + v.value / 100;
    current.months += 1;
    current.partial = current.partial || v.partial;
    byYear.set(year, current);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => a - b)
    .map(([year, y]) => ({
      year,
      value: (y.factor - 1) * 100,
      months: y.months,
      partial: y.partial,
    }));
}
