import { apiFetch } from '@/shared/lib/api';

import {
  requestListSchema,
  requestOptionsSchema,
  type NewRequestForm,
  type RequestOptions,
  type RequestView,
  type ServiceRequest,
} from '../schemas/requests.schemas';

const BASE = '/task/requests';

export async function getRequestOptions(): Promise<RequestOptions> {
  const body = await apiFetch<unknown>(`${BASE}/options`, {
    fallbackError: 'Não foi possível carregar as opções.',
  });
  return requestOptionsSchema.parse(body);
}

export async function listRequests(view: RequestView): Promise<ServiceRequest[]> {
  const body = await apiFetch<unknown>(`${BASE}?visao=${view}`, {
    fallbackError: 'Não foi possível carregar as solicitações.',
  });
  return requestListSchema.parse(body).solicitacoes;
}

export async function createRequest(form: NewRequestForm): Promise<void> {
  await apiFetch<unknown>(BASE, {
    method: 'POST',
    body: JSON.stringify({
      titulo: form.titulo,
      descricao: form.descricao || null,
      solicitante_tipo: form.solicitante_tipo,
      solicitante_nome: form.solicitante_nome || null,
      canal: form.canal,
      fundo_id: form.fundo_id || null,
      recebida_em: form.recebida_em || null,
      prazo: form.prazo || null,
    }),
    fallbackError: 'Não foi possível registrar a solicitação.',
  });
}

export async function triageRequest(id: string, area: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}/triage`, {
    method: 'POST',
    body: JSON.stringify({ area }),
    fallbackError: 'Não foi possível fazer a triagem.',
  });
}

export async function convertRequest(id: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}/convert`, {
    method: 'POST',
    body: JSON.stringify({}),
    fallbackError: 'Não foi possível converter em tarefa.',
  });
}

export async function closeRequest(
  id: string,
  situacao: 'atendida' | 'recusada',
  resposta: string
): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}/close`, {
    method: 'POST',
    body: JSON.stringify({ situacao, resposta }),
    fallbackError: 'Não foi possível encerrar a solicitação.',
  });
}
