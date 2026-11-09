import { apiFetch } from '@/shared/lib/api';

import {
  classificationResponseSchema,
  type Classification,
} from '../schemas/classification.schemas';

const BASE = '/registration/classifications';

const post = (path: string, body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body ?? {}),
    fallbackError,
  });

export async function getClassification(): Promise<Classification> {
  const body = await apiFetch<unknown>(BASE, {
    fallbackError: 'Não foi possível carregar a classificação.',
  });
  return classificationResponseSchema.parse(body);
}

export const createNode = (body: { eixo: string; nome: string; mae_id: string | null }) =>
  post('/nodes', body, 'Não foi possível criar o valor.');

export const renameNode = (id: string, nome: string) =>
  apiFetch<unknown>(`${BASE}/nodes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ nome }),
    fallbackError: 'Não foi possível renomear.',
  });

export const closeNode = (id: string) =>
  post(`/nodes/${id}/close`, {}, 'Não foi possível encerrar o valor.');

export const setCategoryDefault = (categoria: string, no_id: string | null) =>
  post('/category-defaults', { categoria, no_id }, 'Não foi possível mudar o padrão.');

export const setDeskRule = (no_id: string, mesa_id: string | null) =>
  post('/desk-rules', { no_id, mesa_id }, 'Não foi possível mudar a mesa padrão.');

export const setInstrumentClassification = (body: {
  instrumento_id: string;
  eixo: string;
  no_id: string;
}) => post('/instrument-classifications', body, 'Não foi possível classificar o ativo.');

export const endInstrumentClassification = (id: string) =>
  post(`/instrument-classifications/${id}/end`, {}, 'Não foi possível tirar a classificação.');

export const setFundClassification = (body: { fundo_id: string; eixo: string; no_id: string }) =>
  post('/fund-classifications', body, 'Não foi possível classificar o fundo.');

export const endFundClassification = (id: string) =>
  post(`/fund-classifications/${id}/end`, {}, 'Não foi possível tirar a classificação.');

export const setDeskOverride = (body: {
  fundo_id: string;
  instrumento_id: string;
  mesa_id: string;
}) => post('/desk-overrides', body, 'Não foi possível pôr a exceção de mesa.');

export const endDeskOverride = (id: string) =>
  post(`/desk-overrides/${id}/end`, {}, 'Não foi possível tirar a exceção de mesa.');
