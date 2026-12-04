/**
 * Onde está a validade de um documento ou contrato hoje. Compartilhado porque Gestoras e
 * Prestadores contam do mesmo jeito. Funções puras; datas em AAAA-MM-DD.
 */

/** Quantos dias antes da validade o documento já conta como "a vencer". */
export const EXPIRING_DAYS = 30;

export type ValidityState = 'sem_validade' | 'vigente' | 'a_vencer' | 'vencido';

export const addDays = (day: string, days: number): string => {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** Vencido, a vencer (nos próximos 30 dias), vigente ou sem validade. */
export function validityState(validTo: string | null, today: string): ValidityState {
  if (!validTo) return 'sem_validade';
  if (validTo < today) return 'vencido';
  return validTo <= addDays(today, EXPIRING_DAYS) ? 'a_vencer' : 'vigente';
}
