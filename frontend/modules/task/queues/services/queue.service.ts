import { apiFetch } from '@/shared/lib/api';

import {
  itemDetailResponseSchema,
  itemListResponseSchema,
  summaryResponseSchema,
  type ItemListResponse,
  type QueueItemDetail,
  type QueueSummary,
} from '../schemas/queue.schemas';
import type { QueueActionName } from '../types/queue.types';

const BASE = '/task/queues';

export async function listItems(query: URLSearchParams): Promise<ItemListResponse> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`${BASE}/items${suffix}`, {
    fallbackError: 'Não foi possível carregar os itens.',
  });
  return itemListResponseSchema.parse(body);
}

export async function getSummary(): Promise<QueueSummary[]> {
  const body = await apiFetch<unknown>(`${BASE}/summary`, {
    fallbackError: 'Não foi possível carregar as filas.',
  });
  return summaryResponseSchema.parse(body).filas;
}

export async function getItem(id: string): Promise<QueueItemDetail> {
  const body = await apiFetch<unknown>(`${BASE}/items/${id}`, {
    fallbackError: 'Não foi possível carregar o item.',
  });
  return itemDetailResponseSchema.parse(body).item;
}

export async function actOnItem(
  id: string,
  action: { acao: QueueActionName; comentario?: string; area?: string }
): Promise<QueueItemDetail> {
  const body = await apiFetch<unknown>(`${BASE}/items/${id}/actions`, {
    method: 'POST',
    body: JSON.stringify(action),
    fallbackError: 'Não foi possível concluir a ação.',
  });
  return itemDetailResponseSchema.parse(body).item;
}
