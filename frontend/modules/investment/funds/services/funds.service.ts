import { apiFetch } from '@/shared/lib/api';

import {
  fundDetailResponseSchema,
  fundListResponseSchema,
  positionResponseSchema,
  registryResponseSchema,
  type FundDetail,
  type FundOverview,
  type FundRegistry,
  type PositionLines,
} from '../schemas/funds.schemas';

const suffix = (query: URLSearchParams) => (query.toString() ? `?${query.toString()}` : '');

export async function listFunds(query: URLSearchParams): Promise<FundOverview[]> {
  const body = await apiFetch<unknown>(`/investment/funds${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar os fundos.',
  });
  return fundListResponseSchema.parse(body).fundos;
}

export async function getFund(id: string, query: URLSearchParams): Promise<FundDetail> {
  const body = await apiFetch<unknown>(`/investment/funds/${id}${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar o fundo.',
  });
  return fundDetailResponseSchema.parse(body).fundo;
}

export async function getPositionLines(positionId: string): Promise<PositionLines> {
  const body = await apiFetch<unknown>(`/investment/ingestion/positions/${positionId}`, {
    fallbackError: 'Não foi possível carregar a carteira.',
  });
  return positionResponseSchema.parse(body).carteira;
}

export async function getFundRegistry(id: string, query: URLSearchParams): Promise<FundRegistry> {
  const body = await apiFetch<unknown>(`/registration/funds/${id}${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar o cadastro do fundo.',
  });
  return registryResponseSchema.parse(body).fundo;
}
