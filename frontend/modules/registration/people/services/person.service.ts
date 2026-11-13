import { apiFetch, apiFetchBlob } from '@/shared/lib/api';

import {
  createdSchema,
  personDetailResponseSchema,
  personHistoryResponseSchema,
  personListResponseSchema,
  personOptionsResponseSchema,
  type PersonDetail,
  type PersonHistory,
  type PersonListResponse,
  type PersonOptions,
} from '../schemas/person.schemas';
import type { PersonPayload } from '../utils/personForm';

const BASE = '/registration/people';

const withQuery = (path: string, query: URLSearchParams) =>
  query.toString() ? `${path}?${query.toString()}` : path;

const post = <T>(path: string, body: unknown, fallbackError: string) =>
  apiFetch<T>(`${BASE}${path}`, {
    method: 'POST',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    fallbackError,
  });

export async function listPeople(query: URLSearchParams): Promise<PersonListResponse> {
  const body = await apiFetch<unknown>(withQuery(BASE, query), {
    fallbackError: 'Não foi possível carregar as pessoas.',
  });
  return personListResponseSchema.parse(body);
}

export async function getPersonOptions(): Promise<PersonOptions> {
  const body = await apiFetch<unknown>(`${BASE}/options`, {
    fallbackError: 'Não foi possível carregar os fundos.',
  });
  return personOptionsResponseSchema.parse(body);
}

export async function getPerson(id: string): Promise<PersonDetail> {
  const body = await apiFetch<unknown>(`${BASE}/${id}`, {
    fallbackError: 'Não foi possível carregar a pessoa.',
  });
  return personDetailResponseSchema.parse(body).pessoa;
}

export async function getPersonHistory(id: string): Promise<PersonHistory> {
  const body = await apiFetch<unknown>(`${BASE}/${id}/history`, {
    fallbackError: 'Não foi possível carregar o histórico da pessoa.',
  });
  return personHistoryResponseSchema.parse(body).historico;
}

/** Busca para o seletor de "contato de": as pessoas cujo nome ou documento casa com o termo. */
export async function searchPeople(
  term: string
): Promise<{ id: string; label: string; detail: string | null }[]> {
  const result = await listPeople(new URLSearchParams({ busca: term, por_pagina: '20' }));
  return result.pessoas.map((person) => ({
    id: person.id,
    label: person.nome,
    detail: person.documento,
  }));
}

/** Busca para o seletor de distribuidor: só pessoas jurídicas. */
export async function searchLegalEntities(
  term: string
): Promise<{ id: string; label: string; detail: string | null }[]> {
  const result = await listPeople(
    new URLSearchParams({ busca: term, tipo: 'pj', por_pagina: '20' })
  );
  return result.pessoas.map((person) => ({
    id: person.id,
    label: person.nome,
    detail: person.documento,
  }));
}

export async function createPerson(payload: PersonPayload & { tipo: string }): Promise<string> {
  const body = await post<unknown>('', payload, 'Não foi possível criar a pessoa.');
  return createdSchema.parse(body).id;
}

export async function updatePerson(id: string, payload: PersonPayload): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    fallbackError: 'Não foi possível salvar a pessoa.',
  });
}

export async function endPerson(id: string): Promise<void> {
  await post(`/${id}/end`, undefined, 'Não foi possível encerrar a pessoa.');
}

export interface RolePayload {
  papel: string;
  detalhe?: string;
  fundo_id?: string;
  de_quem_id?: string;
  desde?: string;
  /** Só no papel de cotista. */
  classe_id?: string;
  distribuidor_id?: string;
  conta?: string;
  perfil_investidor?: string;
  suitability?: string;
  suitability_data?: string;
}

export async function addRole(personId: string, payload: RolePayload): Promise<void> {
  await post(`/${personId}/roles`, payload, 'Não foi possível atribuir o papel.');
}

export async function endRole(roleId: string): Promise<void> {
  await post(`/roles/${roleId}/end`, {}, 'Não foi possível encerrar o papel.');
}

export interface DocumentInput {
  tipo: string;
  titulo: string;
  data_ref: string;
  validade: string;
}

export async function addDocument(
  personId: string,
  input: DocumentInput,
  file: File
): Promise<void> {
  const data = new FormData();
  data.set('tipo', input.tipo);
  data.set('titulo', input.titulo);
  data.set('data_ref', input.data_ref);
  if (input.validade) data.set('validade', input.validade);
  data.set('arquivo', file);
  await apiFetch<unknown>(`${BASE}/${personId}/documents`, {
    method: 'POST',
    body: data,
    fallbackError: 'Não foi possível guardar o documento.',
  });
}

export function downloadPersonDocument(id: string): Promise<Blob> {
  return apiFetchBlob(`${BASE}/documents/${id}/file`, {
    fallbackError: 'Não foi possível baixar o arquivo.',
  });
}

export async function withdrawPersonDocument(id: string, motivo: string): Promise<void> {
  await post(`/documents/${id}/withdraw`, { motivo }, 'Não foi possível retirar o documento.');
}
