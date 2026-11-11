import { apiFetch } from '@/shared/lib/api';

import {
  issuerDetailResponseSchema,
  issuerHistoryResponseSchema,
  issuerInstrumentsResponseSchema,
  issuerListResponseSchema,
  issuerOptionsResponseSchema,
  type IssuerDetail,
  type IssuerHistory,
  type IssuerInstruments,
  type IssuerListResponse,
  type IssuerOptions,
} from '../schemas/issuer.schemas';

const BASE = '/registration/issuers';

const withQuery = (path: string, query: URLSearchParams) =>
  query.toString() ? `${path}?${query.toString()}` : path;

const send = <T>(method: 'POST' | 'PATCH', path: string, body: unknown, fallbackError: string) =>
  apiFetch<T>(`${BASE}${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    fallbackError,
  });

export async function listIssuers(query: URLSearchParams): Promise<IssuerListResponse> {
  const body = await apiFetch<unknown>(withQuery(BASE, query), {
    fallbackError: 'Não foi possível carregar os emissores.',
  });
  return issuerListResponseSchema.parse(body);
}

export async function getIssuer(id: string, context: URLSearchParams): Promise<IssuerDetail> {
  const body = await apiFetch<unknown>(withQuery(`${BASE}/${id}`, context), {
    fallbackError: 'Não foi possível carregar o emissor.',
  });
  return issuerDetailResponseSchema.parse(body).emissor;
}

/** Os papéis do emissor, pelo cadastro de instrumentos (filtro por CNPJ do emissor). */
export async function listIssuerInstruments(
  cnpj: string,
  context: URLSearchParams
): Promise<IssuerInstruments> {
  const query = new URLSearchParams(context);
  query.set('emissor', cnpj);
  query.set('por_pagina', '500');
  const body = await apiFetch<unknown>(withQuery('/registration/instruments', query), {
    fallbackError: 'Não foi possível carregar os papéis do emissor.',
  });
  return issuerInstrumentsResponseSchema.parse(body);
}

/** Os grupos econômicos (com os emissores de cada um) e os setores das Classificações. */
export async function getIssuerOptions(): Promise<IssuerOptions> {
  const body = await apiFetch<unknown>(`${BASE}/options`, {
    fallbackError: 'Não foi possível carregar os grupos e os setores.',
  });
  return issuerOptionsResponseSchema.parse(body);
}

export async function getIssuerHistory(id: string): Promise<IssuerHistory> {
  const body = await apiFetch<unknown>(`${BASE}/${id}/history`, {
    fallbackError: 'Não foi possível carregar o histórico do emissor.',
  });
  return issuerHistoryResponseSchema.parse(body);
}

/** Os campos de escrita: ausente não muda; `null` limpa. */
export interface IssuerPayload {
  nome?: string | null;
  grupo_id?: string | null;
  setor_id?: string | null;
  rating_publico?: string | null;
  rating_agencia?: string | null;
  rating_data?: string | null;
}

export async function createIssuer(cnpj: string, payload: IssuerPayload): Promise<string> {
  const body = await send<{ id: string }>(
    'POST',
    '',
    { cnpj, ...payload },
    'Não foi possível criar o emissor.'
  );
  return body.id;
}

export async function updateIssuer(id: string, payload: IssuerPayload): Promise<void> {
  await send('PATCH', `/${id}`, payload, 'Não foi possível salvar o emissor.');
}

/** Encerra um emissor criado à mão para o qual nenhum papel aponta. */
export async function endIssuer(id: string): Promise<void> {
  await send('POST', `/${id}/end`, undefined, 'Não foi possível encerrar o emissor.');
}

export async function createGroup(nome: string, observacoes: string | null): Promise<string> {
  const body = await send<{ id: string }>(
    'POST',
    '/groups',
    { nome, observacoes },
    'Não foi possível criar o grupo.'
  );
  return body.id;
}

export async function updateGroup(
  id: string,
  payload: { nome?: string; observacoes?: string | null }
): Promise<void> {
  await send('PATCH', `/groups/${id}`, payload, 'Não foi possível salvar o grupo.');
}

/** Encerra um grupo vazio. */
export async function endGroup(id: string): Promise<void> {
  await send('POST', `/groups/${id}/end`, undefined, 'Não foi possível encerrar o grupo.');
}
