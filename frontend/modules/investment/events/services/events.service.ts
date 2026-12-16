import { apiFetch } from '@/shared/lib/api';

import {
  annulResponseSchema,
  classDetailResponseSchema,
  createResponseSchema,
  overviewResponseSchema,
  previewResponseSchema,
  type ClassDetail,
  type CreateBody,
  type CreateResult,
  type EditBody,
  type EventsOverview,
  type EventTypeId,
  type PreviewResult,
} from '../schemas/events.schemas';

const BASE = '/investment/events/quota';

const post = (path: string, body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    fallbackError,
  });

export async function getOverview(): Promise<EventsOverview> {
  const body = await apiFetch<unknown>(`${BASE}/overview`, {
    fallbackError: 'Não foi possível carregar os eventos de cota.',
  });
  return overviewResponseSchema.parse(body).eventos;
}

export async function getClassDetail(id: string): Promise<ClassDetail> {
  const body = await apiFetch<unknown>(`${BASE}/classes/${encodeURIComponent(id)}`, {
    fallbackError: 'Não foi possível carregar a subclasse.',
  });
  return classDetailResponseSchema.parse(body).classe;
}

/** Lê a lista colada sem gravar nada. */
export async function previewList(input: {
  classId: string;
  type: EventTypeId;
  text: string;
}): Promise<PreviewResult> {
  const body = await post(
    '/preview',
    { classe_id: input.classId, tipo: input.type, texto: input.text },
    'Não foi possível conferir a lista.'
  );
  return previewResponseSchema.parse(body);
}

/** Abre o pedido do evento; outra pessoa aprova. */
export async function createEvents(body: CreateBody): Promise<CreateResult> {
  const result = await post('', body, 'O pedido do evento não foi enviado.');
  return createResponseSchema.parse(result);
}

/** Abre o pedido de edição de um evento ativo; outra pessoa aprova. */
export async function editEvent(id: string, body: EditBody): Promise<string> {
  const result = await apiFetch<unknown>(`${BASE}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
    fallbackError: 'O pedido de edição não foi enviado.',
  });
  return annulResponseSchema.parse(result).pedido_id;
}

/** Abre o pedido de anulação de um evento vigente. */
export async function annulEvent(id: string, reason: string): Promise<string> {
  const result = await post(
    `/${encodeURIComponent(id)}/annul`,
    { motivo: reason },
    'O pedido de anulação não foi enviado.'
  );
  return annulResponseSchema.parse(result).pedido_id;
}
