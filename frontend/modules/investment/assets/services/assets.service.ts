import { apiFetch } from '@/shared/lib/api';

import {
  assetDetailResponseSchema,
  assetListResponseSchema,
  instrumentRegistrySchema,
  type AssetDetail,
  type AssetList,
  type InstrumentRegistry,
} from '../schemas/assets.schemas';

const suffix = (query: URLSearchParams) => (query.toString() ? `?${query.toString()}` : '');

export async function listAssets(query: URLSearchParams): Promise<AssetList> {
  const body = await apiFetch<unknown>(`/investment/assets${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar os ativos.',
  });
  return assetListResponseSchema.parse(body);
}

export async function getAsset(id: string, query: URLSearchParams): Promise<AssetDetail> {
  const body = await apiFetch<unknown>(`/investment/assets/${id}${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar o ativo.',
  });
  return assetDetailResponseSchema.parse(body).ativo;
}

export async function getInstrumentRegistry(
  id: string,
  query: URLSearchParams
): Promise<InstrumentRegistry> {
  const body = await apiFetch<unknown>(`/registration/instruments/${id}${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar o cadastro do ativo.',
  });
  return instrumentRegistrySchema.parse(body).instrumento;
}
