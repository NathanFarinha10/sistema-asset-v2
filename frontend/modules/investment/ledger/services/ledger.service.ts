import { apiFetch } from '@/shared/lib/api';

import {
  boletaResponseSchema,
  bookResponseSchema,
  booksResponseSchema,
  instrumentSearchSchema,
  statementResponseSchema,
  type BoletaForm,
  type BoletaResult,
  type BookView,
  type InstrumentOption,
  type OpenBook,
  type StatementEntry,
} from '../schemas/ledger.schemas';

const BASE = '/investment/ledger';

export async function listBooks(): Promise<OpenBook[]> {
  const body = await apiFetch<unknown>(`${BASE}/books`, {
    fallbackError: 'Não foi possível carregar os livros.',
  });
  return booksResponseSchema.parse(body).livros;
}

export async function getStatement(classId: string): Promise<StatementEntry[]> {
  const body = await apiFetch<unknown>(`${BASE}/classes/${classId}/entries`, {
    fallbackError: 'Não foi possível carregar o extrato.',
  });
  return statementResponseSchema.parse(body).lancamentos;
}

export async function getBook(classId: string, query: URLSearchParams): Promise<BookView> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`${BASE}/classes/${classId}/book${suffix}`, {
    fallbackError: 'Não foi possível carregar o livro.',
  });
  return bookResponseSchema.parse(body).livro;
}

export async function postBoleta(classId: string, boleta: BoletaForm): Promise<BoletaResult> {
  const body = await apiFetch<unknown>(`${BASE}/classes/${classId}/boletas`, {
    method: 'POST',
    body: JSON.stringify(boleta),
    fallbackError: 'Não foi possível lançar a boleta.',
  });
  return boletaResponseSchema.parse(body).boleta;
}

export async function reverseEntry(id: string, motivo: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/entries/${id}/reverse`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível estornar o lançamento.',
  });
}

/** Busca no cadastro de instrumentos (nome, ISIN, ticker, código CETIP). */
export async function searchInstruments(term: string): Promise<InstrumentOption[]> {
  const query = new URLSearchParams({ busca: term, por_pagina: '20' });
  const body = await apiFetch<unknown>(`/registration/instruments?${query.toString()}`, {
    fallbackError: 'Não foi possível buscar os ativos.',
  });
  return instrumentSearchSchema.parse(body).instrumentos;
}
