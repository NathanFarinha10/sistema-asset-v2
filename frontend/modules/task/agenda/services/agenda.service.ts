import { apiFetch, apiFetchBlob } from '@/shared/lib/api';
import type { RecurrenceValue } from '@/shared/components/ui/RecurrenceFields';

import {
  agendaOptionsSchema,
  documentListSchema,
  overviewSchema,
  seriesListSchema,
  syncResultSchema,
  templatesSchema,
  type AgendaOptions,
  type AgendaOverview,
  type FundDocument,
  type NewDocumentForm,
  type NewObligationForm,
  type ObligationTemplates,
  type SeriesRow,
} from '../schemas/agenda.schemas';

const BASE = '/task/agenda';

export async function getAgendaOptions(): Promise<AgendaOptions> {
  const body = await apiFetch<unknown>(`${BASE}/options`, {
    fallbackError: 'Não foi possível carregar as opções da agenda.',
  });
  return agendaOptionsSchema.parse(body);
}

export async function getOverview(query: {
  from: string;
  to: string;
  fundId: string | null;
}): Promise<AgendaOverview> {
  const params = new URLSearchParams({ de: query.from, ate: query.to });
  if (query.fundId) params.set('fundo_id', query.fundId);
  const body = await apiFetch<unknown>(`${BASE}/overview?${params.toString()}`, {
    fallbackError: 'Não foi possível carregar a agenda.',
  });
  return overviewSchema.parse(body).agenda;
}

export async function listSeries(fundId: string | null): Promise<SeriesRow[]> {
  const suffix = fundId ? `?fundo_id=${fundId}` : '';
  const body = await apiFetch<unknown>(`${BASE}/series${suffix}`, {
    fallbackError: 'Não foi possível carregar as obrigações.',
  });
  return seriesListSchema.parse(body).obrigacoes;
}

export async function getTemplates(fundId: string): Promise<ObligationTemplates> {
  const body = await apiFetch<unknown>(`${BASE}/templates?fundo_id=${fundId}`, {
    fallbackError: 'Não foi possível carregar os modelos.',
  });
  return templatesSchema.parse(body);
}

export async function createSeries(form: NewObligationForm, rule: RecurrenceValue): Promise<void> {
  await apiFetch<unknown>(`${BASE}/series`, {
    method: 'POST',
    body: JSON.stringify({
      fundo_id: form.fundo_id,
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
    fallbackError: 'Não foi possível criar a obrigação.',
  });
}

export async function stopSeries(id: string, motivo: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/series/${id}/stop`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível encerrar a obrigação.',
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

export async function syncAgenda(): Promise<{ created: number; opened: number }> {
  const body = await apiFetch<unknown>(`${BASE}/sync`, {
    method: 'POST',
    fallbackError: 'Não foi possível sincronizar a agenda.',
  });
  const result = syncResultSchema.parse(body);
  return { created: result.ocorrencias_criadas, opened: result.itens_abertos };
}

export async function listDocuments(fundId: string | null): Promise<FundDocument[]> {
  const suffix = fundId ? `?fundo_id=${fundId}` : '';
  const body = await apiFetch<unknown>(`${BASE}/documents${suffix}`, {
    fallbackError: 'Não foi possível carregar os documentos.',
  });
  return documentListSchema.parse(body).documentos;
}

/** Guarda o documento (com o arquivo, se houver); `occurrenceId` faz dele uma evidência. */
export async function createDocument(
  form: NewDocumentForm,
  file: File | null,
  occurrenceId: string | null
): Promise<void> {
  const data = new FormData();
  data.set('fundo_id', form.fundo_id);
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

export async function withdrawDocument(id: string, motivo: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/documents/${id}/withdraw`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível retirar o documento.',
  });
}

export function downloadDocument(id: string): Promise<Blob> {
  return apiFetchBlob(`${BASE}/documents/${id}/file`, {
    fallbackError: 'Não foi possível baixar o arquivo.',
  });
}
