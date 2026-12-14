import { apiFetch } from '@/shared/lib/api';

import {
  classOptionsSchema,
  instrumentSearchSchema,
  movementsResponseSchema,
  type BoletaForm,
  type ClassOption,
  type FundMovement,
  type InstrumentOption,
} from '../schemas/movements.schemas';

const BASE = '/investment/movements';

/** As movimentações realizadas do fundo (ou da classe), da mais recente para a mais antiga. */
export async function listMovements(
  query: URLSearchParams
): Promise<{ movimentacoes: FundMovement[]; limitado: boolean }> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`${BASE}${suffix}`, {
    fallbackError: 'Não foi possível carregar as movimentações.',
  });
  return movementsResponseSchema.parse(body);
}

/** Anula a movimentação (com motivo): a boleta que ela cumpriu volta a ficar registrada. */
export async function annulMovement(id: string, motivo: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}/annul`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível anular a movimentação.',
  });
}

export async function postBoleta(boleta: BoletaForm): Promise<string> {
  const body = await apiFetch<{ id: string }>(`${BASE}/boletas`, {
    method: 'POST',
    body: JSON.stringify(boleta),
    fallbackError: 'Não foi possível registrar a boleta.',
  });
  return body.id;
}

export async function cancelBoleta(id: string, motivo: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/boletas/${id}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível cancelar a boleta.',
  });
}

/** As classes em que a boleta pode ser registrada. */
export async function listClassOptions(): Promise<ClassOption[]> {
  const body = await apiFetch<unknown>('/investment/trading/classes', {
    fallbackError: 'Não foi possível carregar os fundos.',
  });
  return classOptionsSchema.parse(body).classes;
}

/** Busca no cadastro de instrumentos (nome, ISIN, ticker, código CETIP). */
export async function searchInstruments(term: string): Promise<InstrumentOption[]> {
  const query = new URLSearchParams({ busca: term, por_pagina: '20' });
  const body = await apiFetch<unknown>(`/registration/instruments?${query.toString()}`, {
    fallbackError: 'Não foi possível buscar os ativos.',
  });
  return instrumentSearchSchema.parse(body).instrumentos;
}
