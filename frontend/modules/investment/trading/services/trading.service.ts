import type { PickerOption } from '@/shared/components/ui/SearchPicker';
import { apiFetch } from '@/shared/lib/api';

import {
  classOptionsSchema,
  idResponseSchema,
  instrumentSearchSchema,
  limitsSchema,
  minuteDetailSchema,
  minuteIdSchema,
  minuteListSchema,
  operationDetailSchema,
  operationListSchema,
  previewSchema,
  prospectOperationDraftSchema,
  votersSchema,
  type MinutePatch,
  type NewOperationForm,
} from '../schemas/trading.schemas';

const BASE = '/investment/trading';

const post = (path: string, body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    fallbackError,
  });

export async function listOperations(query: string) {
  const body = await apiFetch<unknown>(`${BASE}/operations${query ? `?${query}` : ''}`, {
    fallbackError: 'Não foi possível carregar a esteira.',
  });
  return operationListSchema.parse(body);
}

export async function getOperation(id: string) {
  const body = await apiFetch<unknown>(`${BASE}/operations/${id}`, {
    fallbackError: 'Não foi possível carregar a operação.',
  });
  return operationDetailSchema.parse(body).operacao;
}

export async function listClasses() {
  const body = await apiFetch<unknown>(`${BASE}/classes`, {
    fallbackError: 'Não foi possível carregar os fundos.',
  });
  return classOptionsSchema.parse(body).classes;
}

export async function getPreview(classId: string, amount: number | null) {
  const query = new URLSearchParams({ classe_id: classId });
  if (amount && amount > 0) query.set('valor', String(amount));
  const body = await apiFetch<unknown>(`${BASE}/preview?${query.toString()}`, {
    fallbackError: 'Não foi possível calcular a alçada.',
  });
  return previewSchema.parse(body).previa;
}

export async function createOperation(form: NewOperationForm): Promise<string> {
  const body = await post('/operations', form, 'Não foi possível abrir a operação.');
  return idResponseSchema.parse(body).operacao.id;
}

export type StageAction = 'analysis' | 'pretrade' | 'approval' | 'order' | 'check' | 'cancel';

export async function recordStage(id: string, action: StageAction, payload: unknown) {
  await post(`/operations/${id}/${action}`, payload, 'Não foi possível registrar a etapa.');
}

/** Busca no cadastro de instrumentos, já no formato do seletor. */
/** A Nova operação preenchida com um ativo recomendado em Oportunidades › Novos Ativos. */
export async function getProspectOperationDraft(prospectId: string) {
  const body = await apiFetch<unknown>(
    `/investment/trading/draft-from-prospect?ativo=${encodeURIComponent(prospectId)}`,
    { fallbackError: 'Não foi possível ler o ativo recomendado.' }
  );
  return prospectOperationDraftSchema.parse(body);
}

export async function searchAssets(term: string): Promise<(PickerOption & { category: string })[]> {
  const query = new URLSearchParams({ busca: term, por_pagina: '20' });
  const body = await apiFetch<unknown>(`/registration/instruments?${query.toString()}`, {
    fallbackError: 'Não foi possível buscar os ativos.',
  });
  return instrumentSearchSchema.parse(body).instrumentos.map((item) => ({
    id: item.id,
    label: item.nome,
    category: item.categoria,
    detail:
      item.identificadores
        .filter((i) => i.tipo !== 'rotulo_fonte')
        .map((i) => i.valor)
        .join(' · ') || item.categoria,
  }));
}

/* ------------------------------------ comitê ------------------------------------ */

export async function listMinutes() {
  const body = await apiFetch<unknown>(`${BASE}/committee/minutes`, {
    fallbackError: 'Não foi possível carregar as atas.',
  });
  return minuteListSchema.parse(body).atas;
}

export async function getMinute(id: string) {
  const body = await apiFetch<unknown>(`${BASE}/committee/minutes/${id}`, {
    fallbackError: 'Não foi possível carregar a ata.',
  });
  return minuteDetailSchema.parse(body);
}

export async function listVoters() {
  const body = await apiFetch<unknown>(`${BASE}/committee/voters`, {
    fallbackError: 'Não foi possível carregar os participantes.',
  });
  return votersSchema.parse(body).participantes;
}

export async function createMinute(form: {
  fundo_id: string;
  data_reuniao: string;
  titulo: string;
  pauta: string | null;
}): Promise<string> {
  const body = await post('/committee/minutes', form, 'Não foi possível abrir a ata.');
  return minuteIdSchema.parse(body).ata.id;
}

export async function updateMinute(id: string, patch: MinutePatch) {
  await apiFetch<unknown>(`${BASE}/committee/minutes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
    fallbackError: 'Não foi possível salvar a ata.',
  });
}

export async function closeMinute(id: string, decisao: string) {
  await post(`/committee/minutes/${id}/close`, { decisao }, 'Não foi possível fechar a ata.');
}

export async function correctMinute(id: string): Promise<string> {
  const body = await post(
    `/committee/minutes/${id}/correction`,
    {},
    'Não foi possível abrir a correção.'
  );
  return minuteIdSchema.parse(body).ata.id;
}

export async function listLimits() {
  const body = await apiFetch<unknown>(`${BASE}/approval-limits`, {
    fallbackError: 'Não foi possível carregar as alçadas.',
  });
  return limitsSchema.parse(body);
}

export async function setLimit(form: {
  fundo_id: string;
  limite_pct: number;
  inicio: string;
  motivo: string;
}) {
  await post('/approval-limits', form, 'Não foi possível gravar a alçada.');
}
