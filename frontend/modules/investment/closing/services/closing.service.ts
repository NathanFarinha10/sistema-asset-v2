import { apiFetch } from '@/shared/lib/api';

import { dayResponseSchema, type DayView } from '../schemas/closing.schemas';

/** O dia da operação numa data (padrão: hoje, em Brasília). */
export async function getDay(date: string | null): Promise<DayView> {
  const query = date ? `?data=${date}` : '';
  const body = await apiFetch<unknown>(`/investment/closing/day${query}`, {
    fallbackError: 'Não foi possível carregar o dia da operação.',
  });
  return dayResponseSchema.parse(body).dia;
}
