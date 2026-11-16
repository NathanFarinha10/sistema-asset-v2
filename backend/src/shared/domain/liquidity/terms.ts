import { addBusinessDays } from '@shared/domain/calendar';

import { addDays } from './cashProjection';

/**
 * Os prazos do regulamento em datas. O regulamento conta em dias úteis ou corridos (campo do
 * cadastro do fundo); a curva conta em dias corridos. O sistema anterior somava dias corridos
 * sempre (armadilha 15). Puro: o calendário de feriados é o de `shared/domain/calendar`.
 */

export type DayCount = 'uteis' | 'corridos';

const shift = (from: string, days: number, dayCount: DayCount | null): string =>
  dayCount === 'uteis' ? addBusinessDays(from, days) : addDays(from, days);

const between = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * O prazo de resgate (cotização + liquidação) em dias corridos a partir de `asOf`. Nulo quando
 * falta um dos dois prazos.
 */
export function redemptionHorizon(input: {
  asOf: string;
  quotaDays: number | null;
  settlementDays: number | null;
  dayCount: DayCount | null;
}): number | null {
  if (input.quotaDays === null || input.settlementDays === null) return null;
  const quotation = shift(input.asOf, input.quotaDays, input.dayCount);
  return between(input.asOf, shift(quotation, input.settlementDays, input.dayCount));
}

/**
 * As datas sugeridas para um resgate pedido: cotização e liquidação pelo regulamento. É
 * sugestão (regra 12): vale o que o analista grava.
 */
export function suggestDates(input: {
  requestDate: string;
  quotaDays: number | null;
  settlementDays: number | null;
  dayCount: DayCount | null;
}): { quotationDate: string; settlementDate: string } | null {
  if (input.quotaDays === null || input.settlementDays === null) return null;
  const quotationDate = shift(input.requestDate, Math.max(0, input.quotaDays), input.dayCount);
  return {
    quotationDate,
    settlementDate: shift(quotationDate, Math.max(0, input.settlementDays), input.dayCount),
  };
}
