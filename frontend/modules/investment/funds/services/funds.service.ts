import { apiFetch } from '@/shared/lib/api';

import { houseResponseSchema, type HouseOverview } from '../schemas/house.schemas';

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

/** Os Big Numbers da casa (Dashboard Geral › Visão da gestora); nulo sem carteira nenhuma. */
export async function getHouse(query: URLSearchParams): Promise<HouseOverview | null> {
  const body = await apiFetch<unknown>(`/investment/funds/house${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar a visão da gestora.',
  });
  return houseResponseSchema.parse(body).visao;
}
