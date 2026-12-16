import { apiFetch, apiFetchBlob } from '@/shared/lib/api';

import {
  itemDetailResponseSchema,
  itemListResponseSchema,
  peopleResponseSchema,
  summaryResponseSchema,
  type ItemListResponse,
  type NewReminderPayload,
  type QueueItemDetail,
  type QueueManager,
  type QueuePerson,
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
  return (await getSummaryByManager()).areas;
}

/**
 * O resumo por área e as gestoras que a pessoa enxerga. Com `gestora` (CNPJ), as áreas contam só
 * as tarefas dos fundos dessa gestora.
 */
export async function getSummaryByManager(
  gestora?: string
): Promise<{ areas: QueueSummary[]; managers: QueueManager[] }> {
  const suffix = gestora ? `?gestora=${encodeURIComponent(gestora)}` : '';
  const body = await apiFetch<unknown>(`${BASE}/summary${suffix}`, {
    fallbackError: 'Não foi possível carregar as filas.',
  });
  const parsed = summaryResponseSchema.parse(body);
  return { areas: parsed.filas, managers: parsed.gestoras };
}

export interface TeamBoardData {
  areas: QueueSummary[];
  items: ItemListResponse;
  /** Quando a carga terminou (ms desde 1970), para o "Atualizado às". */
  loadedAt: number;
}

/** O que o painel da equipe lê: o resumo por área e todos os itens abertos (o máximo da API). */
export async function getTeamBoardData(): Promise<TeamBoardData> {
  const [areas, items] = await Promise.all([
    getSummary(),
    listItems(new URLSearchParams({ visao: 'abertos' })),
  ]);
  return { areas, items, loadedAt: Date.now() };
}

export async function getItem(id: string): Promise<QueueItemDetail> {
  const body = await apiFetch<unknown>(`${BASE}/items/${id}`, {
    fallbackError: 'Não foi possível carregar o item.',
  });
  return itemDetailResponseSchema.parse(body).item;
}

export async function actOnItem(
  id: string,
  action: {
    acao: QueueActionName;
    comentario?: string;
    area?: string;
    pessoa_id?: string;
  }
): Promise<QueueItemDetail> {
  const body = await apiFetch<unknown>(`${BASE}/items/${id}/actions`, {
    method: 'POST',
    body: JSON.stringify(action),
    fallbackError: 'Não foi possível concluir a ação.',
  });
  return itemDetailResponseSchema.parse(body).item;
}

export interface NewTaskPayload {
  titulo: string;
  descricao: string | null;
  area: string | null;
  prioridade: string;
  prazo: string | null;
  para_mim: boolean;
  /** Atribui direto a este usuário, sem fila. */
  responsavel_id: string | null;
  recorrencia: { regra: unknown; fim: string | null } | null;
}

export async function createTask(payload: NewTaskPayload): Promise<QueueItemDetail> {
  const body = await apiFetch<unknown>(`${BASE}/items`, {
    method: 'POST',
    body: JSON.stringify(payload),
    fallbackError: 'Não foi possível criar a tarefa.',
  });
  return itemDetailResponseSchema.parse(body).item;
}

/** As pessoas a quem se pode delegar, com as áreas de hoje. */
export async function listPeople(): Promise<QueuePerson[]> {
  const body = await apiFetch<unknown>(`${BASE}/people`, {
    fallbackError: 'Não foi possível carregar as pessoas.',
  });
  return peopleResponseSchema.parse(body).pessoas;
}

/** Anexa um documento à tarefa (multipart); devolve a tarefa com a lista de documentos. */
export async function attachDocument(itemId: string, file: File): Promise<QueueItemDetail> {
  const data = new FormData();
  data.set('arquivo', file);
  const body = await apiFetch<unknown>(`${BASE}/items/${itemId}/documents`, {
    method: 'POST',
    body: data,
    fallbackError: 'Não foi possível anexar o documento.',
  });
  return itemDetailResponseSchema.parse(body).item;
}

/** O arquivo do documento vigente, para o navegador salvar. */
export function downloadDocument(documentId: string): Promise<Blob> {
  return apiFetchBlob(`${BASE}/documents/${documentId}/file`, {
    fallbackError: 'Não foi possível baixar o arquivo.',
  });
}

/** Retira o documento, com motivo (o arquivo continua guardado); devolve a tarefa. */
export async function withdrawDocument(
  documentId: string,
  motivo: string
): Promise<QueueItemDetail> {
  const body = await apiFetch<unknown>(`${BASE}/documents/${documentId}/withdraw`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível retirar o documento.',
  });
  return itemDetailResponseSchema.parse(body).item;
}

/** Cria o lembrete da tarefa: quando avisar o responsável no sino; devolve a tarefa. */
export async function addReminder(
  itemId: string,
  payload: NewReminderPayload
): Promise<QueueItemDetail> {
  const body = await apiFetch<unknown>(`${BASE}/items/${itemId}/reminders`, {
    method: 'POST',
    body: JSON.stringify(payload),
    fallbackError: 'Não foi possível criar o lembrete.',
  });
  return itemDetailResponseSchema.parse(body).item;
}

/** Cancela o lembrete (o histórico da tarefa guarda o cancelamento); devolve a tarefa. */
export async function cancelReminder(reminderId: string): Promise<QueueItemDetail> {
  const body = await apiFetch<unknown>(`${BASE}/reminders/${reminderId}/cancel`, {
    method: 'POST',
    fallbackError: 'Não foi possível cancelar o lembrete.',
  });
  return itemDetailResponseSchema.parse(body).item;
}

export async function stopRecurrence(id: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/recurrences/${id}/stop`, {
    method: 'POST',
    fallbackError: 'Não foi possível encerrar a recorrência.',
  });
}
