import { apiFetch } from '@/shared/lib/api';

import {
  assignmentResponseSchema,
  consolidationResponseSchema,
  entryResponseSchema,
  periodsResponseSchema,
  templateResponseSchema,
  templatesResponseSchema,
  type Assignment,
  type Consolidation,
  type Entry,
  type Granularity,
  type LineValue,
  type PeriodRow,
  type TemplateBody,
  type TemplateDetail,
  type TemplatesCatalog,
} from '../schemas/statements.schemas';

const BASE = '/investment/statements';

const send = (path: string, method: 'POST' | 'PUT', body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    fallbackError,
  });

/** A apuração que a API devolve depois de cada passo; nunca nula ali. */
const entryOf = (body: unknown): Entry => {
  const entry = entryResponseSchema.parse(body).apuracao;
  if (!entry) throw new Error('A apuração não voltou da API.');
  return entry;
};

export async function listTemplates(): Promise<TemplatesCatalog> {
  const body = await apiFetch<unknown>(`${BASE}/templates`, {
    fallbackError: 'Não foi possível carregar os modelos.',
  });
  return templatesResponseSchema.parse(body);
}

export async function getTemplate(id: string): Promise<TemplateDetail> {
  const body = await apiFetch<unknown>(`${BASE}/templates/${encodeURIComponent(id)}`, {
    fallbackError: 'Não foi possível carregar o modelo.',
  });
  return templateResponseSchema.parse(body).modelo;
}

export async function createTemplate(
  input: { nome: string; descricao: string | null } & (
    { copiar_de: string } | { linhas: TemplateBody['linhas'] }
  )
): Promise<TemplateDetail> {
  const body = await send('/templates', 'POST', input, 'O modelo não foi criado.');
  return templateResponseSchema.parse(body).modelo;
}

export async function updateTemplate(id: string, input: TemplateBody): Promise<TemplateDetail> {
  const body = await send(
    `/templates/${encodeURIComponent(id)}`,
    'PUT',
    input,
    'O modelo não foi salvo.'
  );
  return templateResponseSchema.parse(body).modelo;
}

export async function endTemplate(id: string): Promise<void> {
  await send(
    `/templates/${encodeURIComponent(id)}/end`,
    'POST',
    undefined,
    'O modelo não foi encerrado.'
  );
}

export async function getAssignment(classId: string): Promise<Assignment> {
  const body = await apiFetch<unknown>(
    `${BASE}/classes/${encodeURIComponent(classId)}/assignment`,
    {
      fallbackError: 'Não foi possível carregar o modelo da subclasse.',
    }
  );
  return assignmentResponseSchema.parse(body).atribuicao;
}

export async function setAssignment(classId: string, templateId: string): Promise<Assignment> {
  const body = await send(
    `/classes/${encodeURIComponent(classId)}/assignment`,
    'PUT',
    { modelo_id: templateId },
    'O modelo não foi atribuído à subclasse.'
  );
  return assignmentResponseSchema.parse(body).atribuicao;
}

export async function listPeriods(classId: string): Promise<PeriodRow[]> {
  const body = await apiFetch<unknown>(`${BASE}/classes/${encodeURIComponent(classId)}/periods`, {
    fallbackError: 'Não foi possível carregar as competências.',
  });
  return periodsResponseSchema.parse(body).competencias;
}

export async function getEntry(classId: string, period: string): Promise<Entry | null> {
  const body = await apiFetch<unknown>(
    `${BASE}/classes/${encodeURIComponent(classId)}/entries/${encodeURIComponent(period)}`,
    { fallbackError: 'Não foi possível carregar a apuração.' }
  );
  return entryResponseSchema.parse(body).apuracao;
}

export async function startEntry(classId: string, period: string): Promise<Entry> {
  const body = await send(
    `/classes/${encodeURIComponent(classId)}/entries`,
    'POST',
    { competencia: period },
    'A apuração não foi iniciada.'
  );
  return entryOf(body);
}

export async function recalculateEntry(id: string): Promise<Entry> {
  const body = await send(
    `/entries/${encodeURIComponent(id)}/recalculate`,
    'POST',
    undefined,
    'A sugestão não foi recalculada.'
  );
  return entryOf(body);
}

export async function saveEntryLines(id: string, lines: LineValue[]): Promise<Entry> {
  const body = await send(
    `/entries/${encodeURIComponent(id)}/lines`,
    'PUT',
    { linhas: lines },
    'Os valores não foram salvos.'
  );
  return entryOf(body);
}

export async function closeEntry(id: string): Promise<Entry> {
  const body = await send(
    `/entries/${encodeURIComponent(id)}/close`,
    'POST',
    undefined,
    'A apuração não foi fechada.'
  );
  return entryOf(body);
}

export async function reopenEntry(id: string, reason: string): Promise<Entry> {
  const body = await send(
    `/entries/${encodeURIComponent(id)}/reopen`,
    'POST',
    { motivo: reason },
    'A apuração não foi reaberta.'
  );
  return entryOf(body);
}

export async function getConsolidation(
  classId: string,
  granularity: Granularity,
  year: number
): Promise<Consolidation> {
  const query = new URLSearchParams({ granularidade: granularity, ano: String(year) });
  const body = await apiFetch<unknown>(
    `${BASE}/classes/${encodeURIComponent(classId)}/consolidation?${query.toString()}`,
    { fallbackError: 'Não foi possível consolidar as apurações.' }
  );
  return consolidationResponseSchema.parse(body);
}
