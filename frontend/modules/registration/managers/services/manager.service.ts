import { apiFetch, apiFetchBlob } from '@/shared/lib/api';

import {
  createdSchema,
  managerDetailSchema,
  managerHistorySchema,
  managerListResponseSchema,
  type DocumentForm,
  type ManagerDetail,
  type ManagerHistory,
  type ManagerListResponse,
  type OfficerForm,
} from '../schemas/manager.schemas';
import type { ManagerPayload } from '../utils/managerForm';

const BASE = '/registration/managers';

const withQuery = (path: string, query: URLSearchParams) =>
  query.toString() ? `${path}?${query.toString()}` : path;

export async function listManagers(query: URLSearchParams): Promise<ManagerListResponse> {
  const body = await apiFetch<unknown>(withQuery(BASE, query), {
    fallbackError: 'Não foi possível carregar as gestoras.',
  });
  return managerListResponseSchema.parse(body);
}

export async function getManager(id: string): Promise<ManagerDetail> {
  const body = await apiFetch<unknown>(`${BASE}/${id}`, {
    fallbackError: 'Não foi possível carregar a gestora.',
  });
  return managerDetailSchema.parse(body);
}

export async function getManagerHistory(id: string): Promise<ManagerHistory> {
  const body = await apiFetch<unknown>(`${BASE}/${id}/history`, {
    fallbackError: 'Não foi possível carregar o histórico da gestora.',
  });
  return managerHistorySchema.parse(body).historico;
}

export async function updateManager(id: string, payload: ManagerPayload): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    fallbackError: 'Não foi possível salvar a ficha da gestora.',
  });
}

/** Os campos vazios do formulário não vão: ausente não manda nada (o padrão do cargo vale). */
const compact = (form: Record<string, string>) =>
  Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ''));

export async function addOfficer(managerId: string, form: OfficerForm): Promise<string> {
  const body = await apiFetch<unknown>(`${BASE}/${managerId}/officers`, {
    method: 'POST',
    body: JSON.stringify(compact(form)),
    fallbackError: 'Não foi possível registrar o responsável.',
  });
  return createdSchema.parse(body).id;
}

export async function endOfficer(officerId: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/officers/${officerId}/end`, {
    method: 'POST',
    body: JSON.stringify({}),
    fallbackError: 'Não foi possível encerrar o cargo.',
  });
}

export async function addManagerDocument(
  managerId: string,
  form: DocumentForm,
  file: File
): Promise<void> {
  const data = new FormData();
  data.set('tipo', form.tipo);
  data.set('titulo', form.titulo);
  data.set('data_ref', form.data_ref);
  if (form.validade) data.set('validade', form.validade);
  data.set('arquivo', file);
  await apiFetch<unknown>(`${BASE}/${managerId}/documents`, {
    method: 'POST',
    body: data,
    fallbackError: 'Não foi possível guardar o documento.',
  });
}

export function downloadManagerDocument(documentId: string): Promise<Blob> {
  return apiFetchBlob(`${BASE}/documents/${documentId}/file`, {
    fallbackError: 'Não foi possível baixar o arquivo.',
  });
}

export async function withdrawManagerDocument(documentId: string, motivo: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/documents/${documentId}/withdraw`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível retirar o documento.',
  });
}
