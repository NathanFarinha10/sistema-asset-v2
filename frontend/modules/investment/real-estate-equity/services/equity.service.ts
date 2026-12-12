import { apiFetch } from '@/shared/lib/api';

import {
  bookSchema,
  booksSchema,
  dashboardSchema,
  organogramSchema,
  projectOptionsSchema,
  projectSchema,
  type BookListItem,
  type BookPayload,
  type EquityBook,
  type EquityDashboard,
  type EquityProject,
  type Organogram,
  type ProjectOption,
} from '../schemas/equity.schemas';

const BASE = '/investment/real-estate-equity';

const withQuery = (path: string, query: URLSearchParams) => {
  const text = query.toString();
  return `${BASE}${path}${text ? `?${text}` : ''}`;
};

/** O dashboard: TIR agregada, MOIC, safras, o caixa consolidado e o track record. */
export async function getEquityDashboard(query: URLSearchParams): Promise<EquityDashboard> {
  const body = await apiFetch<unknown>(withQuery('/dashboard', query), {
    fallbackError: 'Não foi possível carregar o dashboard do Real Estate Equity.',
  });
  return dashboardSchema.parse(body);
}

/** Um empreendimento, com a taxa de desconto do DCF quando a pessoa a muda. */
export async function getEquityProject(id: string, query: URLSearchParams): Promise<EquityProject> {
  const body = await apiFetch<unknown>(withQuery(`/projects/${id}`, query), {
    fallbackError: 'Não foi possível carregar o empreendimento.',
  });
  return projectSchema.parse(body);
}

/** Os empreendimentos com fluxo importado: o que dá para alocar num book. */
export async function listEquityProjects(): Promise<ProjectOption[]> {
  const body = await apiFetch<unknown>(`${BASE}/projects`, {
    fallbackError: 'Não foi possível carregar os empreendimentos.',
  });
  return projectOptionsSchema.parse(body).empreendimentos;
}

export async function getOrganogram(query: URLSearchParams): Promise<Organogram> {
  const body = await apiFetch<unknown>(withQuery('/organogram', query), {
    fallbackError: 'Não foi possível carregar o organograma.',
  });
  return organogramSchema.parse(body);
}

export async function listBooks(query: URLSearchParams): Promise<BookListItem[]> {
  const body = await apiFetch<unknown>(withQuery('/books', query), {
    fallbackError: 'Não foi possível carregar os books.',
  });
  return booksSchema.parse(body).books;
}

export async function getBook(id: string, query: URLSearchParams): Promise<EquityBook> {
  const body = await apiFetch<unknown>(withQuery(`/books/${id}`, query), {
    fallbackError: 'Não foi possível carregar o book.',
  });
  return bookSchema.parse(body).book;
}

export async function createBook(payload: BookPayload): Promise<string> {
  const body = await apiFetch<{ id: string }>(`${BASE}/books`, {
    method: 'POST',
    body: JSON.stringify(payload),
    fallbackError: 'Não foi possível criar o book.',
  });
  return body.id;
}

/** Edita só o que mudou: a lista de alocações, quando vem, substitui a que valia. */
export async function updateBook(id: string, payload: BookPayload): Promise<void> {
  await apiFetch<unknown>(`${BASE}/books/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    fallbackError: 'Não foi possível salvar o book.',
  });
}

export interface FlowAdjustmentPayload {
  mes: string;
  rubrica: string;
  valor: number;
  motivo: string;
}

/** O analista ajusta uma célula do fluxo por cima da planilha (ADR 0013). */
export async function adjustFlow(id: string, payload: FlowAdjustmentPayload): Promise<void> {
  await apiFetch<unknown>(`${BASE}/projects/${id}/flow-adjustments`, {
    method: 'PUT',
    body: JSON.stringify(payload),
    fallbackError: 'Não foi possível gravar o ajuste.',
  });
}

/** Solta o ajuste: a célula volta ao valor da planilha, e o histórico fica. */
export async function releaseFlowAdjustment(
  id: string,
  month: string,
  rubric: string
): Promise<void> {
  await apiFetch<unknown>(`${BASE}/projects/${id}/flow-adjustments/${month}/${rubric}`, {
    method: 'DELETE',
    fallbackError: 'Não foi possível soltar o ajuste.',
  });
}

export async function endBook(id: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/books/${id}/end`, {
    method: 'POST',
    fallbackError: 'Não foi possível encerrar o book.',
  });
}
