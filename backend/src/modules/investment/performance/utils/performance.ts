import { businessDaysBetween, isBusinessDay } from '@shared/domain/calendar';
import {
  daysInMonth,
  indexReturn,
  sortAsc,
  type Quote,
  type SeriesKind,
} from '@shared/domain/marketIndex';

/**
 * O motor de performance (pacote performance; ADR 0008). Funções puras, com metodologia
 * versionada. Um motor só e **uma** definição de janela: no sistema anterior havia quatro, uma
 * por tela, e duas moravam dentro de componente (pacote, seção 7).
 *
 * - O retorno é sempre sobre a cota ajustada por eventos, que chega pronta.
 * - A cota inicial de uma janela é a última em ou antes do fim do período anterior (decisão do
 *   usuário de 12/11/2026). Sem cota antes, a janela é parcial e diz isso.
 * - O benchmark só é comparado onde a série dele existe, e a tela diz o recorte (regra 5).
 * - "% do benchmark" só existe com os dois lados positivos (regra 7).
 * - O anualizado conta dias úteis do calendário, não o número de linhas da série.
 */

export const PERFORMANCE_METHOD_VERSION = '1.0.0';

export const WINDOWS = ['dia', 'mes', 'ano', '12m', '24m', '36m', 'inicio'] as const;
export type WindowId = (typeof WINDOWS)[number];

export const WINDOW_LABELS: Record<WindowId, string> = {
  dia: 'No dia',
  mes: 'No mês',
  ano: 'No ano',
  '12m': '12 meses',
  '24m': '24 meses',
  '36m': '36 meses',
  inicio: 'Desde o início',
};

/** Um dia da série: a cota já ajustada por eventos. */
export interface Point {
  date: string;
  quota: number;
}

/** A série limpa de cotas nulas ou não positivas, em ordem de data. */
export function cleanSeries(series: { date: string; quotaValue: number | null }[]): Point[] {
  return series
    .filter((p) => p.quotaValue !== null && p.quotaValue > 0)
    .map((p) => ({ date: p.date, quota: p.quotaValue as number }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

const monthsAgo = (iso: string, months: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
};

const dayBefore = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/**
 * O fim do período anterior à janela: é em ou antes dele que se busca a cota inicial.
 * - mês: o último dia do mês anterior;
 * - ano: 31/12 do ano anterior;
 * - 12, 24 e 36 meses: a mesma data, tantos meses antes (dias corridos, no calendário);
 * - dia e desde o início não têm fronteira: valem a cota anterior e a primeira da série.
 */
export function windowBoundary(window: WindowId, end: string): string | null {
  if (window === 'mes') return dayBefore(`${end.slice(0, 7)}-01`);
  if (window === 'ano') return `${Number(end.slice(0, 4)) - 1}-12-31`;
  if (window === '12m') return monthsAgo(end, 12);
  if (window === '24m') return monthsAgo(end, 24);
  if (window === '36m') return monthsAgo(end, 36);
  return null;
}

const lastAtOrBefore = (points: Point[], date: string): Point | null => {
  let found: Point | null = null;
  for (const p of points) {
    if (p.date <= date) found = p;
    else break;
  }
  return found;
};

export interface WindowReturn {
  window: WindowId;
  /** O fim do período anterior (nulo no dia e no início). */
  boundary: string | null;
  base: string;
  baseQuota: number;
  end: string;
  endQuota: number;
  return: number;
  /** A série começa depois da fronteira: a base é a primeira cota. */
  partial: boolean;
}

/**
 * O retorno numa janela que termina na última cota em ou antes de `asOf`. Nulo quando não há
 * cota até a data, ou quando a janela não tem dois pontos.
 */
export function windowReturn(points: Point[], window: WindowId, asOf: string): WindowReturn | null {
  const end = lastAtOrBefore(points, asOf);
  if (!end) return null;
  const index = points.indexOf(end);
  let base: Point | null;
  let partial = false;
  const boundary = windowBoundary(window, end.date);
  if (window === 'dia') {
    base = index > 0 ? points[index - 1] : null;
  } else if (window === 'inicio') {
    base = points[0];
  } else {
    base = lastAtOrBefore(points, boundary as string);
    if (!base) {
      base = points[0];
      partial = true;
    }
  }
  if (!base || base.date >= end.date) return null;
  return {
    window,
    boundary,
    base: base.date,
    baseQuota: base.quota,
    end: end.date,
    endQuota: end.quota,
    return: end.quota / base.quota - 1,
    partial,
  };
}

/* ------------------------------------ estatísticas ------------------------------------ */

export interface StatPoint {
  date: string;
  quota: number;
  daily: number | null;
  cumulative: number;
  drawdown: number;
}

export interface Stats {
  points: StatPoint[];
  first: string | null;
  last: string | null;
  /** Retornos da série (carteiras menos uma). */
  observations: number;
  /** Dias úteis do calendário entre a primeira e a última cota. */
  businessDays: number;
  periodReturn: number;
  /** (1 + retorno)^(252 ÷ dias úteis) − 1; nulo com menos de um mês de série. */
  annualized: number | null;
  /** Desvio-padrão amostral dos retornos × √252. */
  volatility: number;
  maxDrawdown: number;
  /** O pico de onde a maior queda partiu, o vale e, se houve, o dia em que a cota voltou ao pico. */
  drawdownPeak: string | null;
  drawdownTrough: string | null;
  drawdownRecovery: string | null;
  best: { date: string; return: number }[];
  worst: { date: string; return: number }[];
  positiveDays: number;
  negativeDays: number;
}

const MIN_BUSINESS_DAYS_TO_ANNUALIZE = 21;

/**
 * As estatísticas da série (`computeReturnStats` do sistema anterior, com duas mudanças: o
 * anualizado conta dias úteis do calendário, e o drawdown ganha as datas). O retorno diário é
 * simples; o zero não conta como dia positivo nem negativo.
 */
export function stats(points: Point[]): Stats {
  const empty: Stats = {
    points: [],
    first: null,
    last: null,
    observations: 0,
    businessDays: 0,
    periodReturn: 0,
    annualized: null,
    volatility: 0,
    maxDrawdown: 0,
    drawdownPeak: null,
    drawdownTrough: null,
    drawdownRecovery: null,
    best: [],
    worst: [],
    positiveDays: 0,
    negativeDays: 0,
  };
  if (points.length === 0) return empty;
  const base = points[0].quota;
  let peak = points[0];
  let maxDrawdown = 0;
  let drawdownPeak: Point | null = null;
  let drawdownTrough: Point | null = null;
  const daily: { date: string; return: number }[] = [];
  const out: StatPoint[] = points.map((p, i) => {
    const d = i === 0 ? null : p.quota / points[i - 1].quota - 1;
    if (d !== null) daily.push({ date: p.date, return: d });
    if (p.quota > peak.quota) peak = p;
    const drawdown = p.quota / peak.quota - 1;
    if (drawdown < maxDrawdown) {
      maxDrawdown = drawdown;
      drawdownPeak = peak;
      drawdownTrough = p;
    }
    return { date: p.date, quota: p.quota, daily: d, cumulative: p.quota / base - 1, drawdown };
  });

  const first = points[0];
  const last = points[points.length - 1];
  const periodReturn = last.quota / first.quota - 1;
  const businessDays = businessDaysBetween(first.date, last.date);
  const n = daily.length;
  const mean = n > 0 ? daily.reduce((s, r) => s + r.return, 0) / n : 0;
  const variance = n > 1 ? daily.reduce((s, r) => s + (r.return - mean) ** 2, 0) / (n - 1) : 0;
  const sorted = [...daily].sort((a, b) => b.return - a.return);
  const peakOfDrawdown = drawdownPeak as Point | null;
  const troughOfDrawdown = drawdownTrough as Point | null;
  const recovery =
    peakOfDrawdown && troughOfDrawdown
      ? (points.find((p) => p.date > troughOfDrawdown.date && p.quota >= peakOfDrawdown.quota) ??
        null)
      : null;
  return {
    points: out,
    first: first.date,
    last: last.date,
    observations: n,
    businessDays,
    periodReturn,
    annualized:
      businessDays >= MIN_BUSINESS_DAYS_TO_ANNUALIZE
        ? Math.pow(1 + periodReturn, 252 / businessDays) - 1
        : null,
    volatility: Math.sqrt(variance) * Math.sqrt(252),
    maxDrawdown,
    drawdownPeak: peakOfDrawdown?.date ?? null,
    drawdownTrough: troughOfDrawdown?.date ?? null,
    drawdownRecovery: recovery?.date ?? null,
    best: sorted.slice(0, 5),
    worst: sorted.slice(-5).reverse(),
    positiveDays: daily.filter((r) => r.return > 0).length,
    negativeDays: daily.filter((r) => r.return < 0).length,
  };
}

export interface Gap {
  lastBefore: string;
  firstAfter: string;
  calendarDays: number;
  /** O que a lacuna vira no retorno de "um dia". */
  quotaChange: number;
}

const calendarDaysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Os buracos da série: mais de `minimum` dias corridos sem cota (regra 10). */
export function gaps(points: Point[], minimum = 30): Gap[] {
  const found: Gap[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const days = calendarDaysBetween(points[i - 1].date, points[i].date);
    if (days > minimum) {
      found.push({
        lastBefore: points[i - 1].date,
        firstAfter: points[i].date,
        calendarDays: days,
        quotaChange: points[i].quota / points[i - 1].quota - 1,
      });
    }
  }
  return found;
}

/* ------------------------------------ benchmark ------------------------------------ */

export const BENCHMARK_KINDS = ['indice', 'percentual', 'spread'] as const;
export type BenchmarkKind = (typeof BENCHMARK_KINDS)[number];

export interface BenchmarkSpec {
  kind: BenchmarkKind;
  indexCode: string;
  seriesKind: SeriesKind;
  /** `percentual`: 110 = 110% da taxa de cada dia. */
  percent: number | null;
  /** `spread`: 6 = 6% a.a., capitalizado em 252 dias úteis. */
  spread: number | null;
}

const number = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 4 });

/** Como o benchmark se lê: "CDI", "110% do CDI", "IPCA + 6% a.a.". */
export function benchmarkLabel(spec: BenchmarkSpec, indexName: string): string {
  if (spec.kind === 'percentual') return `${number(spec.percent ?? 100)}% do ${indexName}`;
  if (spec.kind === 'spread') return `${indexName} + ${number(spec.spread ?? 0)}% a.a.`;
  return indexName;
}

/**
 * O retorno do benchmark entre duas datas (convenções decididas pelo usuário em 12/11/2026):
 * - índice puro: o retorno da série;
 * - percentual de uma taxa diária: o percentual aplicado sobre a taxa de cada dia;
 * - índice mais spread: (1 + índice) × (1 + spread)^(dias úteis ÷ 252) − 1.
 */
export function benchmarkReturn(
  spec: BenchmarkSpec,
  quotes: Quote[],
  from: string,
  to: string,
): number {
  if (spec.kind === 'percentual') {
    const share = (spec.percent ?? 100) / 100;
    let factor = 1;
    for (const q of sortAsc(quotes)) {
      if (q.date > from && q.date <= to) factor *= 1 + (q.value / 100) * share;
    }
    return factor - 1;
  }
  const index = indexReturn(spec.seriesKind, quotes, from, to);
  if (spec.kind === 'spread') {
    const days = businessDaysBetween(from, to);
    return (1 + index) * Math.pow(1 + (spec.spread ?? 0) / 100, days / 252) - 1;
  }
  return index;
}

export interface Coverage {
  first: string | null;
  last: string | null;
}

/**
 * De quando a quando a série do índice existe. A inflação mensal vem carimbada no dia 1º e vale
 * o mês inteiro: a cobertura vai até o último dia do último mês publicado.
 */
export function coverage(kind: SeriesKind, quotes: Quote[]): Coverage {
  const sorted = sortAsc(quotes);
  if (sorted.length === 0) return { first: null, last: null };
  const lastDate = sorted[sorted.length - 1].date;
  if (kind !== 'inflacao_mensal') return { first: sorted[0].date, last: lastDate };
  const ym = lastDate.slice(0, 7);
  return { first: sorted[0].date, last: `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}` };
}

/**
 * Folga, em dias corridos, entre a data-base e a primeira cotação do benchmark. Num índice
 * diário, a base de sexta é coberta por uma série que começa na segunda: o rendimento conta a
 * partir do dia seguinte à base.
 */
export const BENCHMARK_START_SLACK_DAYS = 5;

/** A base `date` está coberta pela série que começa em `first`? */
export function coversStart(date: string, first: string | null): boolean {
  if (first === null) return false;
  const limit = new Date(`${first}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() - BENCHMARK_START_SLACK_DAYS);
  return date >= limit.toISOString().slice(0, 10);
}

export interface ComparableSpan {
  from: string;
  to: string;
  cutStart: boolean;
  cutEnd: boolean;
}

/**
 * O trecho da janela do fundo que a série do benchmark cobre (`janelaComparavel`). Dia sem
 * cotação não rende no cálculo do índice: comparar só o trecho em comum, e dizer qual é, é a
 * única leitura honesta. No fim vale o mesmo: o CDI chega com atraso, e a comparação para na
 * última cotação.
 */
export function comparableSpan(dates: string[], cover: Coverage): ComparableSpan | null {
  if (dates.length === 0 || !cover.first || !cover.last) return null;
  const ordered = [...dates].sort();
  const from = ordered.find((d) => coversStart(d, cover.first));
  const to = [...ordered].reverse().find((d) => d <= (cover.last as string));
  if (!from || !to || from >= to) return null;
  return {
    from,
    to,
    cutStart: from !== ordered[0],
    cutEnd: to !== ordered[ordered.length - 1],
  };
}

export interface Comparison {
  return: number;
  benchmark: number | null;
  /** Em pontos percentuais. */
  excess: number | null;
  /** Só com os dois lados positivos. */
  percentOfBenchmark: number | null;
}

/** Monta a comparação de uma ponta contra o benchmark da mesma janela. */
export function compareToBenchmark(fundReturn: number, benchmark: number | null): Comparison {
  const r = Number.isFinite(fundReturn) ? fundReturn : 0;
  if (benchmark === null || !Number.isFinite(benchmark)) {
    return { return: r, benchmark: null, excess: null, percentOfBenchmark: null };
  }
  return {
    return: r,
    benchmark,
    excess: (r - benchmark) * 100,
    percentOfBenchmark: benchmark > 0 && r > 0 ? (r / benchmark) * 100 : null,
  };
}

export interface WindowComparison extends Comparison {
  from: string;
  to: string;
  cutStart: boolean;
  cutEnd: boolean;
}

/**
 * A comparação de uma janela (de `base` a `end`) com o benchmark, só no trecho que a série dele
 * cobre: o retorno do fundo é o do mesmo trecho. Nula quando não há trecho em comum.
 */
export function compareWindow(
  points: Point[],
  base: string,
  end: string,
  spec: BenchmarkSpec,
  quotes: Quote[],
): WindowComparison | null {
  const inside = points.filter((p) => p.date >= base && p.date <= end);
  const span = comparableSpan(
    inside.map((p) => p.date),
    coverage(spec.seriesKind, quotes),
  );
  if (!span) return null;
  const start = inside.find((p) => p.date === span.from) as Point;
  const finish = inside.find((p) => p.date === span.to) as Point;
  return {
    ...compareToBenchmark(
      finish.quota / start.quota - 1,
      benchmarkReturn(spec, quotes, span.from, span.to),
    ),
    ...span,
  };
}

/* ------------------------------------ tabela mensal ------------------------------------ */

export interface MonthRow {
  /** AAAA-MM. */
  month: string;
  from: string;
  to: string;
  return: number;
  /** O primeiro mês da série conta do primeiro dia dela. */
  firstPartial: boolean;
  /** O último mês ainda não fechou: vai até a última carteira. */
  incomplete: boolean;
}

const lastBusinessDayOfMonth = (ym: string): string => {
  let day = `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}`;
  while (!isBusinessDay(day)) day = dayBefore(day);
  return day;
};

/**
 * O retorno de cada mês: da última cota em ou antes do fim do mês anterior até a última cota do
 * mês. É a tabela que a lâmina teria, sobre a cota ajustada (as Demonstrações do sistema
 * anterior usavam a cota sem ajuste: +1.902,6% no mês do grupamento do BTowers).
 */
export function monthlyTable(points: Point[]): MonthRow[] {
  const rows: MonthRow[] = [];
  const months = [...new Set(points.map((p) => p.date.slice(0, 7)))];
  months.forEach((month, index) => {
    const inside = points.filter((p) => p.date.startsWith(month));
    const to = inside[inside.length - 1];
    const before = lastAtOrBefore(points, dayBefore(`${month}-01`));
    const from = before ?? inside[0];
    if (from.date >= to.date) return;
    rows.push({
      month,
      from: from.date,
      to: to.date,
      return: to.quota / from.quota - 1,
      firstPartial: before === null,
      incomplete: index === months.length - 1 && to.date < lastBusinessDayOfMonth(month),
    });
  });
  return rows;
}
