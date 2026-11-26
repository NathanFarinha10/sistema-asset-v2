import { apiFetch } from '@/shared/lib/api';

import {
  marketHistoryResponseSchema,
  marketMonthlyResponseSchema,
  marketResponseSchema,
  type MarketHistory,
  type MarketMonthly,
  type MarketOverview,
} from '../schemas/market.schemas';

/** A variação mensal de CDI, INCC, IPCA e IGP-M, com o acumulado de cada ano. */
export async function getMarketMonthly(query: URLSearchParams): Promise<MarketMonthly> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`/registration/market/monthly${suffix}`, {
    fallbackError: 'Não foi possível carregar a variação mensal.',
  });
  return marketMonthlyResponseSchema.parse(body).mensal;
}

/** As séries de juros e de inflação dos gráficos, numa janela de meses (0 = todo o histórico). */
export async function getMarketHistory(query: URLSearchParams): Promise<MarketHistory> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`/registration/market/history${suffix}`, {
    fallbackError: 'Não foi possível carregar o histórico do mercado.',
  });
  return marketHistoryResponseSchema.parse(body).historico;
}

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
