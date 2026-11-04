import { apiFetch } from '@/shared/lib/api';

import {
  issuerDetailResponseSchema,
  issuerInstrumentsResponseSchema,
  issuerListResponseSchema,
  type IssuerDetail,
  type IssuerInstruments,
  type IssuerListResponse,
} from '../schemas/issuer.schemas';

const withQuery = (path: string, query: URLSearchParams) =>
  query.toString() ? `${path}?${query.toString()}` : path;

export async function listIssuers(query: URLSearchParams): Promise<IssuerListResponse> {
  const body = await apiFetch<unknown>(withQuery('/registration/issuers', query), {
    fallbackError: 'Não foi possível carregar os emissores.',
  });
  return issuerListResponseSchema.parse(body);
}

export async function getIssuer(id: string, context: URLSearchParams): Promise<IssuerDetail> {
  const body = await apiFetch<unknown>(withQuery(`/registration/issuers/${id}`, context), {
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
