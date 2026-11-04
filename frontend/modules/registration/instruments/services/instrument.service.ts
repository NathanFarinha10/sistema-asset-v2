import { apiFetch } from '@/shared/lib/api';

import {
  instrumentDetailResponseSchema,
  instrumentListResponseSchema,
  type InstrumentDetail,
  type InstrumentListResponse,
} from '../schemas/instrument.schemas';

/** A lista do cadastro de instrumentos, com filtros, pendências e paginação. */
export async function listInstruments(query: URLSearchParams): Promise<InstrumentListResponse> {
  const body = await apiFetch<unknown>(`/registration/instruments?${query.toString()}`, {
    fallbackError: 'Não foi possível carregar os instrumentos.',
  });
  return instrumentListResponseSchema.parse(body);
}

/** Um instrumento, na data e no conhecimento do contexto da URL. */
export async function getInstrument(
  id: string,
  context: URLSearchParams
): Promise<InstrumentDetail> {
  const suffix = context.toString() ? `?${context.toString()}` : '';
  const body = await apiFetch<unknown>(`/registration/instruments/${id}${suffix}`, {
    fallbackError: 'Não foi possível carregar o instrumento.',
  });
  return instrumentDetailResponseSchema.parse(body).instrumento;
}
