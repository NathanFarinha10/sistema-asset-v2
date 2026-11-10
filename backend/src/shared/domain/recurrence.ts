import { z } from 'zod';

import { addBusinessDays, isBusinessDay } from './calendar';

/**
 * A regra de recorrência da plataforma (pacote atividades, "Não trazer"): uma regra só, pura e
 * testada, para as obrigações da Agenda e as tarefas recorrentes. No sistema anterior havia três
 * motores, e o de tarefas e obrigações transbordava o fim de mês (31/01 virava 03/03), não
 * tinha dia útil nem fim de série, e a próxima nascia do clique em concluir.
 *
 * Aqui a ocorrência k é calculada direto da data inicial, nunca da anterior: a série não "anda"
 * para o dia 3 depois de um fevereiro. As datas são AAAA-MM-DD no calendário ANBIMA.
 */

export const RECURRENCE_UNITS = ['dia', 'semana', 'mes', 'ano'] as const;
export type RecurrenceUnit = (typeof RECURRENCE_UNITS)[number];

/**
 * Âncora no mês (só para mês e ano):
 * - `mesmo_dia`: o dia da data inicial, cortado no último dia do mês curto;
 * - `ultimo_dia_util`: o último dia útil do mês;
 * - `dias_uteis_apos_periodo`: N dias úteis depois do fim do mês da ocorrência (o fim do
 *   período), como "até 45 dias após o trimestre".
 */
export const RECURRENCE_ANCHORS = [
  'mesmo_dia',
  'ultimo_dia_util',
  'dias_uteis_apos_periodo',
] as const;
export type RecurrenceAnchor = (typeof RECURRENCE_ANCHORS)[number];

/** Data que não é dia útil: vai para o anterior (prazo), para o seguinte, ou fica. */
export const RECURRENCE_ADJUSTS = ['anterior', 'seguinte', 'manter'] as const;
export type RecurrenceAdjust = (typeof RECURRENCE_ADJUSTS)[number];

export interface RecurrenceRule {
  /** Nula: acontece uma vez só, na data inicial. */
  unit: RecurrenceUnit | null;
  interval: number;
  anchor: RecurrenceAnchor;
  /** Para `dias_uteis_apos_periodo`. */
  offset: number;
  adjust: RecurrenceAdjust;
}

export const ONCE: RecurrenceRule = {
  unit: null,
  interval: 1,
  anchor: 'mesmo_dia',
  offset: 0,
  adjust: 'anterior',
};

const pad = (n: number) => String(n).padStart(2, '0');
const fromIso = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);
const daysInMonth = (year: number, month0: number) =>
  new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();

const addDays = (iso: string, days: number) => {
  const d = fromIso(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
};

function adjustDay(iso: string, adjust: RecurrenceAdjust): string {
  if (adjust === 'manter' || isBusinessDay(iso)) return iso;
  let d = iso;
  const step = adjust === 'anterior' ? -1 : 1;
  while (!isBusinessDay(d)) d = addDays(d, step);
  return d;
}

function lastBusinessDay(year: number, month0: number): string {
  let d = `${year}-${pad(month0 + 1)}-${pad(daysInMonth(year, month0))}`;
  while (!isBusinessDay(d)) d = addDays(d, -1);
  return d;
}

/** A ocorrência k (k = 0 é a primeira) da série que começa em `start`. */
export function occurrenceAt(rule: RecurrenceRule, start: string, k: number): string {
  if (!rule.unit || k === 0) {
    if (!rule.unit || rule.anchor === 'mesmo_dia') return adjustDay(start, rule.adjust);
  }
  const n = Math.max(1, Math.floor(rule.interval)) * k;
  if (rule.unit === 'dia') return adjustDay(addDays(start, n), rule.adjust);
  if (rule.unit === 'semana') return adjustDay(addDays(start, n * 7), rule.adjust);
  const s = fromIso(start);
  const months = rule.unit === 'mes' ? n : n * 12;
  const total = s.getUTCMonth() + months;
  const year = s.getUTCFullYear() + Math.floor(total / 12);
  const month0 = ((total % 12) + 12) % 12;
  if (rule.anchor === 'ultimo_dia_util') return lastBusinessDay(year, month0);
  if (rule.anchor === 'dias_uteis_apos_periodo') {
    const end = `${year}-${pad(month0 + 1)}-${pad(daysInMonth(year, month0))}`;
    return addBusinessDays(end, Math.max(0, rule.offset));
  }
  const day = Math.min(s.getUTCDate(), daysInMonth(year, month0));
  return adjustDay(`${year}-${pad(month0 + 1)}-${pad(day)}`, rule.adjust);
}

const MAX_OCCURRENCES = 2000;

/** As datas da série entre `from` e `to` (inclusive), respeitando o fim da série. */
export function occurrencesBetween(
  rule: RecurrenceRule,
  start: string,
  endsOn: string | null,
  from: string,
  to: string,
): string[] {
  const out: string[] = [];
  for (let k = 0; k < MAX_OCCURRENCES; k += 1) {
    const date = occurrenceAt(rule, start, k);
    if ((endsOn && date > endsOn) || date > to) break;
    if (date >= from && out[out.length - 1] !== date) out.push(date);
    if (!rule.unit) break;
  }
  return out;
}

/** A primeira data da série depois de `after`; nula quando a série acabou. */
export function nextOccurrence(
  rule: RecurrenceRule,
  start: string,
  endsOn: string | null,
  after: string,
): string | null {
  for (let k = 0; k < MAX_OCCURRENCES; k += 1) {
    const date = occurrenceAt(rule, start, k);
    if (endsOn && date > endsOn) return null;
    if (date > after) return date;
    if (!rule.unit) return null;
  }
  return null;
}

/** Descrição da regra em português, para a tela. */
export function describeRule(rule: RecurrenceRule): string {
  if (!rule.unit) return 'Não se repete';
  const every =
    rule.unit === 'mes' && rule.interval === 3
      ? 'Trimestral'
      : rule.unit === 'mes' && rule.interval === 6
        ? 'Semestral'
        : rule.interval === 1
          ? { dia: 'Diária', semana: 'Semanal', mes: 'Mensal', ano: 'Anual' }[rule.unit]
          : `A cada ${rule.interval} ${{ dia: 'dias', semana: 'semanas', mes: 'meses', ano: 'anos' }[rule.unit]}`;
  if (rule.unit === 'mes' || rule.unit === 'ano') {
    if (rule.anchor === 'ultimo_dia_util') return `${every}, no último dia útil do mês`;
    if (rule.anchor === 'dias_uteis_apos_periodo') {
      return `${every}, ${rule.offset} dias úteis após o fim do período`;
    }
  }
  return every;
}

/**
 * A regra como chega da tela (contrato em português): `unidade` nula é "uma vez só". Usado pela
 * Agenda e pelas tarefas recorrentes.
 */
export const recurrenceRuleSchema = z
  .object({
    unidade: z.enum(RECURRENCE_UNITS).nullable(),
    intervalo: z.number().int().min(1).max(60).default(1),
    ancora: z.enum(RECURRENCE_ANCHORS).default('mesmo_dia'),
    deslocamento: z.number().int().min(0).max(60).default(0),
    ajuste: z.enum(RECURRENCE_ADJUSTS).default('anterior'),
  })
  .transform((r): RecurrenceRule => ({
    unit: r.unidade,
    interval: r.intervalo,
    anchor: r.ancora,
    offset: r.deslocamento,
    adjust: r.ajuste,
  }));

/** A regra no contrato de saída. */
export const ruleOut = (r: RecurrenceRule) => ({
  unidade: r.unit,
  intervalo: r.interval,
  ancora: r.anchor,
  deslocamento: r.offset,
  ajuste: r.adjust,
  descricao: describeRule(r),
});
