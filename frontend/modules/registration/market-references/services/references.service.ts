import { apiFetch } from '@/shared/lib/api';

import {
  calendarResponseSchema,
  correctionFormSchema,
  correctionRequestedSchema,
  createdSeriesSchema,
  holidayFormSchema,
  newSeriesFormSchema,
  referencesResponseSchema,
  seriesPointsResponseSchema,
  type Calendar,
  type CorrectionInput,
  type CreatedSeries,
  type HolidayInput,
  type References,
  type SeriesPoints,
} from '../schemas/references.schemas';

const BASE = '/registration/market';

export async function getReferences(): Promise<References> {
  const body = await apiFetch<unknown>(`${BASE}/references`, {
    fallbackError: 'Não foi possível carregar os índices e as curvas.',
  });
  return referencesResponseSchema.parse(body).referencias;
}

export async function getSeriesPoints(id: string, limit = 60): Promise<SeriesPoints> {
  const body = await apiFetch<unknown>(
    `${BASE}/series/${encodeURIComponent(id)}/points?limite=${limit}`,
    { fallbackError: 'Não foi possível carregar os pontos da série.' }
  );
  return seriesPointsResponseSchema.parse(body);
}

/** Cria a série do SGS: o backend confere o número na fonte e guarda o histórico (demora). */
export async function createSeries(input: unknown): Promise<CreatedSeries> {
  const payload = newSeriesFormSchema.parse(input);
  const body = await apiFetch<unknown>(`${BASE}/series`, {
    method: 'POST',
    body: JSON.stringify(payload),
    fallbackError: 'A série não foi criada.',
  });
  return createdSeriesSchema.parse(body);
}

export async function endSeries(id: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/series/${encodeURIComponent(id)}/end`, {
    method: 'POST',
    body: '{}',
    fallbackError: 'A série não foi encerrada.',
  });
}

/** Pede a correção de um ponto: outra pessoa aprova em Atividades › Aprovações. */
export async function requestCorrection(id: string, input: CorrectionInput): Promise<string> {
  const payload = correctionFormSchema.parse(input);
  const body = await apiFetch<unknown>(`${BASE}/series/${encodeURIComponent(id)}/corrections`, {
    method: 'POST',
    body: JSON.stringify(payload),
    fallbackError: 'O pedido de correção não foi enviado.',
  });
  return correctionRequestedSchema.parse(body).pedido_id;
}

export async function getCalendar(year: number): Promise<Calendar> {
  const body = await apiFetch<unknown>(`${BASE}/calendar?ano=${year}`, {
    fallbackError: 'Não foi possível carregar o calendário.',
  });
  return calendarResponseSchema.parse(body).calendario;
}

export async function addHoliday(input: HolidayInput): Promise<void> {
  const payload = holidayFormSchema.parse(input);
  await apiFetch<unknown>(`${BASE}/calendar/holidays`, {
    method: 'POST',
    body: JSON.stringify(payload),
    fallbackError: 'O feriado não foi lançado.',
  });
}

export async function withdrawHoliday(id: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/calendar/holidays/${encodeURIComponent(id)}/withdraw`, {
    method: 'POST',
    body: '{}',
    fallbackError: 'O feriado não foi retirado.',
  });
}
