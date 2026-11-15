import { apiFetch } from '@/shared/lib/api';

import {
  assetAnnulResponseSchema,
  assetCreateResponseSchema,
  assetDetailResponseSchema,
  assetOverviewResponseSchema,
  assetPreviewResponseSchema,
  type AssetCreateBody,
  type AssetCreateResult,
  type AssetEventDetail,
  type AssetEventsOverview,
  type AssetPreviewBody,
  type AssetPreviewResult,
} from '../schemas/assetEvents.schemas';

const BASE = '/investment/events/assets';

const post = (path: string, body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    fallbackError,
  });

export async function getAssetOverview(): Promise<AssetEventsOverview> {
  const body = await apiFetch<unknown>(`${BASE}/overview`, {
    fallbackError: 'Não foi possível carregar os eventos de ativos.',
  });
  return assetOverviewResponseSchema.parse(body).eventos_de_ativos;
}

export async function getAssetEvent(id: string): Promise<AssetEventDetail> {
  const body = await apiFetch<unknown>(`${BASE}/${encodeURIComponent(id)}`, {
    fallbackError: 'Não foi possível carregar o evento.',
  });
  return assetDetailResponseSchema.parse(body).evento;
}

/** Mostra quais livros receberiam os lançamentos, sem gravar nada. */
export async function previewAssetEvent(body: AssetPreviewBody): Promise<AssetPreviewResult> {
  const result = await post('/preview', body, 'Não foi possível conferir o evento.');
  return assetPreviewResponseSchema.parse(result);
}

/** Abre o pedido de lançamento; outra pessoa aprova. */
export async function createAssetEvent(body: AssetCreateBody): Promise<AssetCreateResult> {
  const result = await post('', body, 'O pedido de lançamento não foi enviado.');
  return assetCreateResponseSchema.parse(result);
}

/** Abre o pedido de anulação de um evento vigente. */
export async function annulAssetEvent(id: string, reason: string): Promise<string> {
  const result = await post(
    `/${encodeURIComponent(id)}/annul`,
    { motivo: reason },
    'O pedido de anulação não foi enviado.'
  );
  return assetAnnulResponseSchema.parse(result).pedido_id;
}
