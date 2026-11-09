import { apiFetch } from '@/shared/lib/api';

import { marketResponseSchema, type MarketOverview } from '../schemas/market.schemas';

export async function getMarket(query: URLSearchParams): Promise<MarketOverview> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`/registration/market/overview${suffix}`, {
    fallbackError: 'Não foi possível carregar o mercado.',
  });
  return marketResponseSchema.parse(body).mercado;
}

/** Coleta agora: SGS, Focus e ETTJ. */
export async function collectMarket(): Promise<void> {
  await apiFetch<unknown>('/registration/market/collections', {
    method: 'POST',
    body: '{}',
    fallbackError: 'Não foi possível coletar o mercado.',
  });
}
