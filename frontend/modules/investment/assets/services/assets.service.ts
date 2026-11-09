import { apiFetch } from '@/shared/lib/api';

import {
  assetDetailResponseSchema,
  assetListResponseSchema,
  deskExposureResponseSchema,
  instrumentRegistrySchema,
  type AssetDetail,
  type AssetList,
  type DeskExposure,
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

/** A exposição própria de cada mesa na data. */
export async function getDeskExposure(query: URLSearchParams): Promise<DeskExposure> {
  const body = await apiFetch<unknown>(`/investment/assets/desks${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar a exposição por mesa.',
  });
  return deskExposureResponseSchema.parse(body).exposicao;
}
