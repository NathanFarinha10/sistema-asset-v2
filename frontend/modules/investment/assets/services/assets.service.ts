import { apiFetch } from '@/shared/lib/api';

import {
  assetDetailResponseSchema,
  assetEvolutionResponseSchema,
  assetListResponseSchema,
  assetClassEvolutionResponseSchema,
  assetClassExposureResponseSchema,
  instrumentRegistrySchema,
  type AssetDetail,
  type AssetEvolution,
  type AssetList,
  type AssetClassEvolution,
  type AssetClassExposure,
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

/** A posição do ativo mês a mês: valor, quantidade, PU médio e a variação por quantidade e preço. */
export async function getAssetEvolution(
  id: string,
  query: URLSearchParams
): Promise<AssetEvolution> {
  const body = await apiFetch<unknown>(`/investment/assets/${id}/evolution${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar a evolução da posição.',
  });
  return assetEvolutionResponseSchema.parse(body).evolucao;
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

/** A exposição própria de cada classe de ativo na data. */
export async function getAssetClassExposure(query: URLSearchParams): Promise<AssetClassExposure> {
  const body = await apiFetch<unknown>(`/investment/assets/asset-classes${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar a exposição por classe de ativo.',
  });
  return assetClassExposureResponseSchema.parse(body).exposicao;
}

/** A exposição por classe de ativo mês a mês (a casa, ou os fundos de `fundos`). */
export async function getAssetClassEvolution(query: URLSearchParams): Promise<AssetClassEvolution> {
  const body = await apiFetch<unknown>(
    `/investment/assets/asset-classes/evolution${suffix(query)}`,
    {
      fallbackError: 'Não foi possível carregar a evolução da exposição por classe de ativo.',
    }
  );
  return assetClassEvolutionResponseSchema.parse(body).evolucao;
}
