import { apiFetch } from '@/shared/lib/api';

import { dayResponseSchema, type DayView } from '../schemas/closing.schemas';
import { upcomingResponseSchema, type UpcomingEvents } from '../schemas/upcoming.schemas';

/** O dia da operação numa data (padrão: hoje, em Brasília). */
export async function getDay(date: string | null): Promise<DayView> {
  const query = date ? `?data=${date}` : '';
  const body = await apiFetch<unknown>(`/investment/closing/day${query}`, {
    fallbackError: 'Não foi possível carregar o dia da operação.',
  });
  return dayResponseSchema.parse(body).dia;
}

/** Eventos próximos de fundos e de ativos a partir da data (padrão: hoje), em `days` dias. */
export async function getUpcoming(date: string | null, days = 30): Promise<UpcomingEvents> {
  const query = new URLSearchParams({ dias: String(days) });
  if (date) query.set('data', date);
  const body = await apiFetch<unknown>(`/investment/closing/upcoming?${query.toString()}`, {
    fallbackError: 'Não foi possível carregar os eventos próximos.',
  });
  return upcomingResponseSchema.parse(body).eventos;
}
