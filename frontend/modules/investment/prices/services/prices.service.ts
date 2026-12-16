import { apiFetch } from '@/shared/lib/api';

import {
  assetDetailResponseSchema,
  pricesResponseSchema,
  requestResponseSchema,
  type AnnulBody,
  type ManualBody,
  type PriceAssetDetail,
  type PricesOverview,
} from '../schemas/prices.schemas';

const BASE = '/investment/prices';

const withDate = (path: string, asOf: string | null) =>
  asOf ? `${path}?data=${encodeURIComponent(asOf)}` : path;

const post = (path: string, body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    fallbackError,
  });

/** Todo ativo da carteira mais recente de cada subclasse até a data, com o preço escolhido. */
export async function getPrices(asOf: string | null): Promise<PricesOverview> {
  const body = await apiFetch<unknown>(withDate(`${BASE}/`, asOf), {
    fallbackError: 'Não foi possível carregar os preços.',
  });
  return pricesResponseSchema.parse(body).precos;
}

/** O preço escolhido e o anterior, as observações da janela e os preços manuais do ativo. */
export async function getPriceAsset(id: string, asOf: string | null): Promise<PriceAssetDetail> {
  const path = withDate(`${BASE}/instruments/${encodeURIComponent(id)}`, asOf);
  const body = await apiFetch<unknown>(path, {
    fallbackError: 'Não foi possível carregar o preço do ativo.',
  });
  return assetDetailResponseSchema.parse(body).ativo;
}

/** Abre o pedido de preço manual; outra pessoa aprova. Devolve o id do pedido. */
export async function requestManualPrice(body: ManualBody): Promise<string> {
  const result = await post('/manual', body, 'O pedido de preço manual não foi enviado.');
  return requestResponseSchema.parse(result).pedido_id;
}

/** Abre o pedido de anulação de um preço manual vigente. */
export async function annulManualPrice(id: string, body: AnnulBody): Promise<string> {
  const result = await post(
    `/manual/${encodeURIComponent(id)}/annul`,
    body,
    'O pedido de anulação não foi enviado.'
  );
  return requestResponseSchema.parse(result).pedido_id;
}
