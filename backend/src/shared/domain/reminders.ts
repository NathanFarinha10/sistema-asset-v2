import { subtractBusinessDays } from './calendar';

/**
 * Regras puras dos lembretes de tarefa (Atividades). Sem banco: é o que os testes cobrem.
 *
 * O lembrete não é uma tarefa de agendador: é uma regra guardada na tarefa, avaliada na leitura do
 * sino. Dado o prazo da tarefa e o dia de hoje, a regra diz se o aviso já vale; o estado da pessoa
 * (dispensado, adiado) decide se ele aparece.
 */

/** `antes_do_prazo`: N dias úteis antes do prazo da tarefa. `data_fixa`: um dia escolhido. */
export const REMINDER_KINDS = ['antes_do_prazo', 'data_fixa'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** Até quantos dias úteis antes do prazo a regra pode ser configurada. */
export const MAX_BUSINESS_DAYS_BEFORE = 30;

export interface ReminderRule {
  kind: ReminderKind;
  /** `antes_do_prazo`: dias úteis antes do prazo; 0 = no dia do prazo. */
  businessDaysBefore: number | null;
  /** `data_fixa`: o dia do aviso, `AAAA-MM-DD`. */
  fixedOn: string | null;
}

/**
 * O dia em que o aviso passa a valer. `null` quando a regra não tem como calcular: a tarefa sem
 * prazo não dispara `antes_do_prazo` (volta a valer se o prazo for definido depois).
 */
export function reminderTriggerDay(rule: ReminderRule, dueDate: string | null): string | null {
  if (rule.kind === 'data_fixa') return rule.fixedOn;
  if (!dueDate || rule.businessDaysBefore === null) return null;
  return subtractBusinessDays(dueDate, rule.businessDaysBefore);
}

/** `2026-12-20` → `20/12/2026`. */
const brDate = (day: string): string => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;

/** A regra em uma frase, para o histórico da tarefa e para a tela. */
export function reminderSummary(rule: ReminderRule): string {
  if (rule.kind === 'data_fixa')
    return `Em ${rule.fixedOn ? brDate(rule.fixedOn) : 'data a definir'}`;
  const days = rule.businessDaysBefore ?? 0;
  if (days === 0) return 'No dia do prazo';
  return `${days} ${days === 1 ? 'dia útil' : 'dias úteis'} antes do prazo`;
}

export interface ReminderPersonState {
  dismissedAt: Date | null;
  /** `AAAA-MM-DD`: o aviso só volta a aparecer neste dia. */
  snoozedUntil: string | null;
}

/** O aviso aparece para a pessoa: o dia chegou, ela não o dispensou e ele não está adiado. */
export function reminderIsVisible(
  triggerDay: string | null,
  state: ReminderPersonState | null,
  today: string,
): boolean {
  if (!triggerDay || triggerDay > today) return false;
  if (!state) return true;
  if (state.dismissedAt) return false;
  return !state.snoozedUntil || state.snoozedUntil <= today;
}

export interface ReminderInput {
  kind: ReminderKind;
  businessDaysBefore: number | null;
  fixedOn: string | null;
}

/**
 * O que impede de criar a regra, em texto para a tela; `null` quando está tudo certo. A regra
 * `antes_do_prazo` precisa de prazo na tarefa, e a `data_fixa` não pode ser de um dia que passou.
 */
export function reminderProblem(
  input: ReminderInput,
  context: { dueDate: string | null; today: string },
): string | null {
  if (input.kind === 'antes_do_prazo') {
    if (input.businessDaysBefore === null) return 'Informe quantos dias úteis antes do prazo.';
    if (!context.dueDate) return 'A tarefa não tem prazo: defina o prazo ou use uma data fixa.';
    return null;
  }
  if (!input.fixedOn) return 'Informe o dia do lembrete.';
  if (input.fixedOn < context.today) return 'O dia do lembrete já passou.';
  return null;
}
