import { apiFetch, apiFetchBlob } from '@/shared/lib/api';
import type { RecurrenceValue } from '@/shared/components/ui/RecurrenceFields';

import {
  agendaOptionsSchema,
  historySchema,
  overviewSchema,
  seriesListSchema,
  templatesSchema,
  type AgendaOptions,
  type AgendaOverview,
  type AgendaSubject,
  type HistoryEntry,
  type NewDocumentForm,
  type NewObligationForm,
  type ObligationTemplates,
  type SeriesRow,
} from '../schemas/agenda.schemas';

const BASE = '/task/agenda';

/** O parâmetro de query/corpo do sujeito: `fundo_id`, `gestora_id` ou `ativo_id`. */
export const SUBJECT_PARAM: Record<AgendaSubject['kind'], string> = {
  fundo: 'fundo_id',
  gestora: 'gestora_id',
  ativo: 'ativo_id',
};

export async function getAgendaOptions(): Promise<AgendaOptions> {
  const body = await apiFetch<unknown>(`${BASE}/options`, {
    fallbackError: 'Não foi possível carregar as opções da agenda.',
  });
  return agendaOptionsSchema.parse(body);
}

export async function getOverview(query: {
  from: string;
  to: string;
  subject: AgendaSubject | null;
}): Promise<AgendaOverview> {
  const params = new URLSearchParams({ de: query.from, ate: query.to });
  if (query.subject) params.set(SUBJECT_PARAM[query.subject.kind], query.subject.id);
  const body = await apiFetch<unknown>(`${BASE}/overview?${params.toString()}`, {
    fallbackError: 'Não foi possível carregar a agenda.',
  });
  return overviewSchema.parse(body).agenda;
}

/** O histórico do sujeito: documentos, vencimentos que já aconteceram e a vida dos eventos. */
export async function getHistory(subject: AgendaSubject): Promise<HistoryEntry[]> {
  const body = await apiFetch<unknown>(
    `${BASE}/history?${SUBJECT_PARAM[subject.kind]}=${encodeURIComponent(subject.id)}`,
    { fallbackError: 'Não foi possível carregar o histórico.' }
  );
  return historySchema.parse(body).historico;
}

export async function listSeries(subject: AgendaSubject | null): Promise<SeriesRow[]> {
  const suffix = subject ? `?${SUBJECT_PARAM[subject.kind]}=${encodeURIComponent(subject.id)}` : '';
  const body = await apiFetch<unknown>(`${BASE}/series${suffix}`, {
    fallbackError: 'Não foi possível carregar os eventos.',
  });
  return seriesListSchema.parse(body).obrigacoes;
}

export async function getTemplates(fundId: string): Promise<ObligationTemplates> {
  const body = await apiFetch<unknown>(`${BASE}/templates?fundo_id=${fundId}`, {
    fallbackError: 'Não foi possível carregar os modelos.',
  });
  return templatesSchema.parse(body);
}

export async function createSeries(
  subject: AgendaSubject,
  form: NewObligationForm,
  rule: RecurrenceValue
): Promise<void> {
  await apiFetch<unknown>(`${BASE}/series`, {
    method: 'POST',
    body: JSON.stringify({
      [SUBJECT_PARAM[subject.kind]]: subject.id,
      titulo: form.titulo,
      categoria: form.categoria,
      area: form.area,
      regra: rule,
      inicio: form.inicio,
      fim: form.fim || null,
      antecedencia_dias_uteis: form.antecedencia,
      observacoes: form.observacoes || null,
      modelo: form.modelo || null,
    }),
    fallbackError: 'Não foi possível criar o evento.',
  });
}

export async function stopSeries(id: string, motivo: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/series/${id}/stop`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível encerrar o evento.',
  });
}

export async function closeOccurrence(
  id: string,
  situacao: 'cumprida' | 'cancelada',
  observacao: string | null
): Promise<void> {
  await apiFetch<unknown>(`${BASE}/occurrences/${id}/close`, {
    method: 'POST',
    body: JSON.stringify({ situacao, observacao }),
    fallbackError: 'Não foi possível fechar a ocorrência.',
  });
}

/** Guarda a evidência do vencimento (o documento ligado à ocorrência, com o arquivo, se houver). */
export async function createDocument(
  subject: AgendaSubject,
  form: NewDocumentForm,
  file: File | null,
  occurrenceId: string | null
): Promise<void> {
  const data = new FormData();
  data.set(SUBJECT_PARAM[subject.kind], subject.id);
  data.set('tipo', form.tipo);
  data.set('titulo', form.titulo);
  data.set('data_ref', form.data_ref);
  if (form.resumo) data.set('resumo', form.resumo);
  if (form.contraparte) data.set('contraparte', form.contraparte);
  if (form.vigencia_inicio) data.set('vigencia_inicio', form.vigencia_inicio);
  if (form.vigencia_fim) data.set('vigencia_fim', form.vigencia_fim);
  if (form.protocolo) data.set('protocolo', form.protocolo);
  if (occurrenceId) data.set('ocorrencia_id', occurrenceId);
  if (file) data.set('arquivo', file);
  await apiFetch<unknown>(`${BASE}/documents`, {
    method: 'POST',
    body: data,
    fallbackError: 'Não foi possível guardar o documento.',
  });
}

export function downloadDocument(id: string): Promise<Blob> {
  return apiFetchBlob(`${BASE}/documents/${id}/file`, {
    fallbackError: 'Não foi possível baixar o arquivo.',
  });
}
