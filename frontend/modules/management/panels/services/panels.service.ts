import { apiFetch } from '@/shared/lib/api';

import {
  cardTypesSchema,
  panelDetailSchema,
  panelIdSchema,
  panelListSchema,
  type CardType,
  type PanelDetail,
  type PanelSummary,
} from '../schemas/panels.schemas';

const BASE = '/management/panels';

export async function listPanels(): Promise<PanelSummary[]> {
  const body = await apiFetch<unknown>(BASE, {
    fallbackError: 'Não foi possível carregar os painéis.',
  });
  return panelListSchema.parse(body).paineis;
}

export async function listCardTypes(): Promise<CardType[]> {
  const body = await apiFetch<unknown>(`${BASE}/card-types`, {
    fallbackError: 'Não foi possível carregar as métricas.',
  });
  return cardTypesSchema.parse(body).tipos;
}

export async function getPanel(id: string): Promise<PanelDetail> {
  const body = await apiFetch<unknown>(`${BASE}/${id}`, {
    fallbackError: 'Não foi possível carregar o painel.',
  });
  return panelDetailSchema.parse(body).painel;
}

export async function createPanel(nome: string, descricao: string | null): Promise<string> {
  const body = await apiFetch<unknown>(BASE, {
    method: 'POST',
    body: JSON.stringify({ nome, descricao }),
    fallbackError: 'Não foi possível criar o painel.',
  });
  return panelIdSchema.parse(body).painel.id;
}

export async function savePanel(
  id: string,
  patch: {
    nome?: string;
    descricao?: string | null;
    visibilidade?: 'privado' | 'compartilhado';
    cartoes?: { metrica: string; parametros: Record<string, string> }[];
  }
): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
    fallbackError: 'Não foi possível salvar o painel.',
  });
}

export async function archivePanel(id: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}/archive`, {
    method: 'POST',
    body: '{}',
    fallbackError: 'Não foi possível arquivar o painel.',
  });
}

export async function duplicatePanel(id: string): Promise<string> {
  const body = await apiFetch<unknown>(`${BASE}/${id}/duplicate`, {
    method: 'POST',
    body: '{}',
    fallbackError: 'Não foi possível duplicar o painel.',
  });
  return panelIdSchema.parse(body).painel.id;
}
