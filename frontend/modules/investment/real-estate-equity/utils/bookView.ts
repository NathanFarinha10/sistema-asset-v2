import { EMPTY_VALUE } from '@/shared/utils/format';

import type { Timeline } from '../schemas/equity.schemas';

/**
 * A leitura gráfica do book: só o desenho (eixos, faixas, barras e consultas por mês). Nenhuma conta
 * de negócio mora aqui (ADR 0008): o capital, o pico, o payback, o previsto e o desvio vêm da API.
 */

const MONTH_NAMES = [
  'JAN',
  'FEV',
  'MAR',
  'ABR',
  'MAI',
  'JUN',
  'JUL',
  'AGO',
  'SET',
  'OUT',
  'NOV',
  'DEZ',
] as const;

/** O número do mês no calendário (ano × 12 + mês), para medir distâncias entre `AAAA-MM`. */
export function monthIndex(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
}

export function monthFromIndex(index: number): string {
  const year = Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, '0')}`;
}

export const nextMonth = (month: string): string => monthFromIndex(monthIndex(month) + 1);
export const previousMonth = (month: string): string => monthFromIndex(monthIndex(month) - 1);

/** `2028-03` → "MAR/2028" (ou "MAR/28" com `short`); vazio é "—". */
export function formatMonthName(month: string | null | undefined, short = false): string {
  if (!month || !/^\d{4}-\d{2}/.test(month)) return EMPTY_VALUE;
  const name = MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? EMPTY_VALUE;
  return `${name}/${short ? month.slice(2, 4) : month.slice(0, 4)}`;
}

/** `2029-11` → "4T 2029": o payback se lê pelo trimestre. */
export function formatQuarter(month: string | null | undefined): string {
  if (!month || !/^\d{4}-\d{2}/.test(month)) return EMPTY_VALUE;
  const quarter = Math.floor((Number(month.slice(5, 7)) - 1) / 3) + 1;
  return `${quarter}T ${month.slice(0, 4)}`;
}

export interface MonthRange {
  from: string;
  to: string;
}

export type GanttKind = 'launch' | 'works' | 'delivery';

export interface GanttSegment extends MonthRange {
  kind: GanttKind;
}

export type CreditKind = 'drawdown' | 'repayment';

export interface CreditSegment extends MonthRange {
  kind: CreditKind;
}

export const GANTT_LABELS: Record<GanttKind | CreditKind, string> = {
  launch: 'Lançamento',
  works: 'Obra',
  delivery: 'Entrega',
  drawdown: 'Crédito · liberações',
  repayment: 'Amortização',
};

/**
 * As barras de um projeto no cronograma: lançamento até o início da obra, a obra, o mês da entrega
 * e, em linha fina, o crédito (da primeira à última liberação, e da primeira à última amortização).
 * O que a planilha não traz não vira barra.
 */
export function ganttOf(timeline: Timeline): { segments: GanttSegment[]; credit: CreditSegment[] } {
  const segments: GanttSegment[] = [];
  const { lancamento, obra_inicio: worksFrom, obra_fim: worksTo, entrega } = timeline;
  if (lancamento && worksFrom && monthIndex(lancamento) < monthIndex(worksFrom)) {
    segments.push({ kind: 'launch', from: lancamento, to: previousMonth(worksFrom) });
  }
  if (worksFrom && worksTo) segments.push({ kind: 'works', from: worksFrom, to: worksTo });
  if (entrega) segments.push({ kind: 'delivery', from: entrega, to: entrega });

  const credit: CreditSegment[] = [];
  const drawFrom = timeline.financiamento_inicio;
  const drawTo = timeline.liberacao_fim ?? timeline.financiamento_fim;
  if (drawFrom && drawTo) credit.push({ kind: 'drawdown', from: drawFrom, to: drawTo });
  if (timeline.amortizacao_inicio && timeline.desligamento) {
    credit.push({
      kind: 'repayment',
      from: timeline.amortizacao_inicio,
      to: timeline.desligamento,
    });
  }
  return { segments, credit };
}

/** Os projetos por início de obra; quem não tem obra no fluxo vai para o fim, por nome. */
export function sortedByStart<T extends Timeline>(timelines: readonly T[]): T[] {
  return [...timelines].sort((a, b) => {
    if (a.obra_inicio && b.obra_inicio) {
      return a.obra_inicio.localeCompare(b.obra_inicio) || a.nome.localeCompare(b.nome);
    }
    if (a.obra_inicio) return -1;
    if (b.obra_inicio) return 1;
    return a.nome.localeCompare(b.nome);
  });
}

/**
 * O primeiro e o último mês do desenho: o fluxo consolidado e tudo o que o cronograma mostra.
 * Nulo sem nenhum mês.
 */
export function bookSpan(
  flowMonths: readonly string[],
  timelines: readonly Timeline[]
): MonthRange | null {
  const months: string[] = [...flowMonths];
  for (const t of timelines) {
    const { segments, credit } = ganttOf(t);
    for (const s of [...segments, ...credit]) months.push(s.from, s.to);
  }
  if (months.length === 0) return null;
  const sorted = months.sort();
  return { from: sorted[0], to: sorted[sorted.length - 1] };
}

/**
 * As duas faixas do desenho: o ciclo de obras (do primeiro início ao último fim de obra) e, logo
 * depois, as entregas (até a última entrega). Cada uma é nula quando a planilha não a traz.
 */
export function cycleBands(timelines: readonly Timeline[]): {
  works: MonthRange | null;
  deliveries: MonthRange | null;
} {
  const starts = timelines.flatMap((t) => (t.obra_inicio ? [t.obra_inicio] : [])).sort();
  const ends = timelines.flatMap((t) => (t.obra_fim ? [t.obra_fim] : [])).sort();
  const works =
    starts.length > 0 && ends.length > 0 ? { from: starts[0], to: ends[ends.length - 1] } : null;
  const deliveries = timelines.flatMap((t) => (t.entrega ? [t.entrega] : [])).sort();
  const lastDelivery = deliveries[deliveries.length - 1];
  const from = works ? nextMonth(works.to) : (deliveries[0] ?? null);
  return {
    works,
    deliveries:
      from && lastDelivery && monthIndex(lastDelivery) >= monthIndex(from)
        ? { from, to: lastDelivery }
        : null,
  };
}

/** Quem está em obra e quem entrega em cada mês: o cruzamento do caixa com o cronograma. */
export function activeAt(
  month: string,
  timelines: readonly Timeline[]
): { works: string[]; deliveries: string[] } {
  const at = monthIndex(month);
  const works = timelines
    .filter(
      (t) =>
        t.obra_inicio !== null &&
        t.obra_fim !== null &&
        monthIndex(t.obra_inicio) <= at &&
        at <= monthIndex(t.obra_fim)
    )
    .map((t) => t.nome);
  const deliveries = timelines.filter((t) => t.entrega === month).map((t) => t.nome);
  return { works, deliveries };
}

/** O valor de uma série mensal em `AAAA-MM` ou o último ponto antes dele; nulo se ainda não começou. */
export function lastAtOrBefore<T extends { mes: string }>(
  points: readonly T[],
  month: string
): T | null {
  let found: T | null = null;
  for (const point of points) {
    if (point.mes <= month) found = point;
    else break;
  }
  return found;
}

/** O desvio da obra com o sinal e a unidade: "+3,2 pp" (adiantada) ou "−15,0 pp" (atrasada). */
export function formatDeviation(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY_VALUE;
  const text = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(value));
  if (value === 0 || text === '0,0') return '0,0 pp';
  return `${value > 0 ? '+' : '−'}${text} pp`;
}
