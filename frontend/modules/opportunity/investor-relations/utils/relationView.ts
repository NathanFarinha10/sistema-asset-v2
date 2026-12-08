import { z } from 'zod';

import type { CsvColumn } from '@/shared/lib/exportCsv';
import type { XlsxColumn } from '@/shared/lib/exportXlsx';
import { normalizeForSearch } from '@/shared/utils/search';

import type { PartyItem, RelationTask } from '../schemas/relation.schemas';

/**
 * Relações com Investidores na tela (funções puras): as abas e o estado da URL, os filtros do
 * cadastro e da prospecção, o agrupamento dos quadros e as colunas de exportação.
 */

export const RELATION_TABS = [
  { id: 'painel', label: 'Painel' },
  { id: 'prospeccao', label: 'Prospecção' },
  { id: 'cadastro', label: 'Cadastro' },
  { id: 'tarefas', label: 'Tarefas' },
  { id: 'negocios', label: 'Negócios' },
] as const;
export type RelationTab = (typeof RELATION_TABS)[number]['id'];

export interface RelationState {
  tab: RelationTab;
  partyId: string | null;
  taskId: string | null;
}

export function parseRelationState(params: Pick<URLSearchParams, 'get'>): RelationState {
  const id = (key: string) => {
    const parsed = z.uuid().safeParse(params.get(key));
    return parsed.success ? parsed.data : null;
  };
  const tab = params.get('aba');
  return {
    tab: RELATION_TABS.find((t) => t.id === tab)?.id ?? 'painel',
    partyId: id('relacao'),
    taskId: id('tarefa'),
  };
}

/** A aba é do endereço; trocar de aba fecha a relação e a tarefa abertas. */
export function withRelationState(
  current: URLSearchParams,
  change: Partial<RelationState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value) next.set(key, value);
    else next.delete(key);
  };
  if (change.tab !== undefined) {
    set('aba', change.tab === 'painel' ? null : change.tab);
    next.delete('relacao');
    next.delete('tarefa');
    // O funil de Negócios guarda a oportunidade aberta na URL: sai junto com a aba.
    next.delete('oportunidade');
  }
  if (change.partyId !== undefined) set('relacao', change.partyId);
  if (change.taskId !== undefined) set('tarefa', change.taskId);
  return next;
}

// --------------------------------------------------------------------------------------------
// Filtros
// --------------------------------------------------------------------------------------------

export interface PartyFilters {
  query: string;
  stage: string;
  institution: string;
  playerType: string;
  area: string;
  classification: string;
  status: string;
}

export const EMPTY_FILTERS: PartyFilters = {
  query: '',
  stage: '',
  institution: '',
  playerType: '',
  area: '',
  classification: '',
  status: '',
};

export const hasActiveFilters = (f: PartyFilters) =>
  Object.values(f).some((value) => value.trim() !== '');

function matchesQuery(query: string, fields: (string | null | undefined)[]): boolean {
  const terms = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = normalizeForSearch(fields.filter(Boolean).join(' '));
  return terms.every((term) => haystack.includes(term));
}

/** Os filtros se combinam (todos precisam valer); a busca olha nome, documento e responsável. */
export function filterParties(parties: PartyItem[], f: PartyFilters): PartyItem[] {
  return parties.filter(
    (p) =>
      matchesQuery(f.query, [p.nome, p.documento, p.responsavel?.nome]) &&
      (!f.stage || p.etapa === f.stage) &&
      (!f.status || p.status === f.status) &&
      (!f.playerType || p.tipo_player === f.playerType) &&
      (!f.institution || p.instituicoes.some((i) => i.id === f.institution)) &&
      (!f.area || p.areas.some((a) => a.id === f.area)) &&
      (!f.classification || p.classificacao === f.classification)
  );
}

// --------------------------------------------------------------------------------------------
// Quadros
// --------------------------------------------------------------------------------------------

/** Uma coluna por etapa, na ordem do fluxo; a relação sem coluna conhecida não some: vai à primeira. */
export function groupByStage(parties: PartyItem[], stageIds: string[]) {
  const first = stageIds[0];
  return stageIds.map((id) => ({
    id,
    items: parties.filter((p) => (stageIds.includes(p.etapa) ? p.etapa : first) === id),
  }));
}

export function groupTasksByColumn(tasks: RelationTask[], columnIds: string[]) {
  return columnIds.map((id) => ({ id, items: tasks.filter((t) => t.coluna === id) }));
}

export const PRIORITY_TONES: Record<string, 'overdue' | 'gold' | 'neutral' | 'tag'> = {
  urgente: 'overdue',
  alta: 'gold',
  media: 'neutral',
  baixa: 'tag',
};

export const STATUS_LABEL: Record<PartyItem['status'], string> = {
  aberto: 'Aberto',
  ganho: 'Ganho',
  perdido: 'Perdido',
};

/** A tarefa concluída ou cancelada não volta ao quadro de andamento. */
export const isTaskClosed = (column: string) => column === 'concluida' || column === 'cancelada';

// --------------------------------------------------------------------------------------------
// Exportação (CSV e Excel): a mesma lista que a tela mostra, com os filtros aplicados
// --------------------------------------------------------------------------------------------

const names = (tags: { nome: string | null }[]) =>
  tags
    .map((t) => t.nome)
    .filter(Boolean)
    .join(', ');

export const PARTY_CSV_COLUMNS: CsvColumn<PartyItem>[] = [
  { title: 'Nome', value: (p) => p.nome },
  { title: 'Documento', value: (p) => p.documento },
  { title: 'Tipo de player', value: (p) => p.tipo_player_nome },
  { title: 'Instituições', value: (p) => names(p.instituicoes) },
  { title: 'Áreas de atuação', value: (p) => names(p.areas) },
  { title: 'Classificação', value: (p) => p.classificacao_nome },
  { title: 'Etapa', value: (p) => p.etapa_nome },
  { title: 'Status', value: (p) => STATUS_LABEL[p.status] },
  { title: 'Contatos', value: (p) => p.contatos },
  { title: 'Ticket estimado (R$)', value: (p) => p.ticket_estimado },
  { title: 'Responsável', value: (p) => p.responsavel?.nome },
  { title: 'Última interação', value: (p) => p.ultima_interacao?.slice(0, 10) },
  { title: 'Motivo da perda', value: (p) => p.motivo_perda },
];

export const PARTY_XLSX_COLUMNS: XlsxColumn<PartyItem>[] = [
  { title: 'Nome', value: (p) => p.nome, width: 36 },
  { title: 'Documento', value: (p) => p.documento, width: 20 },
  { title: 'Tipo de player', value: (p) => p.tipo_player_nome, width: 20 },
  { title: 'Instituições', value: (p) => names(p.instituicoes), width: 28 },
  { title: 'Áreas de atuação', value: (p) => names(p.areas), width: 28 },
  { title: 'Classificação', value: (p) => p.classificacao_nome, width: 16 },
  { title: 'Etapa', value: (p) => p.etapa_nome, width: 20 },
  { title: 'Status', value: (p) => STATUS_LABEL[p.status], width: 12 },
  { title: 'Contatos', value: (p) => p.contatos, kind: 'inteiro', width: 10 },
  { title: 'Ticket estimado', value: (p) => p.ticket_estimado, kind: 'moeda', width: 20 },
  { title: 'Responsável', value: (p) => p.responsavel?.nome, width: 24 },
  { title: 'Última interação', value: (p) => p.ultima_interacao?.slice(0, 10), kind: 'data' },
  { title: 'Motivo da perda', value: (p) => p.motivo_perda, width: 30 },
];

/** Aberto é neutro, ganho é dourado e perdido é terracota (nunca vermelho). */
export const STATUS_TONE: Record<PartyItem['status'], 'neutral' | 'gold' | 'overdue'> = {
  aberto: 'neutral',
  ganho: 'gold',
  perdido: 'overdue',
};

/** Número digitado em pt-BR ("1.500.000,50"); vazio é `null`; texto inválido também. */
export function parseTicket(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const normalized = t.includes(',')
    ? t.replace(/\./g, '').replace(',', '.')
    : /^\d{1,3}(\.\d{3})+$/.test(t)
      ? t.replace(/\./g, '')
      : t;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/** Os valores de um catálogo marcados num campo de múltipla escolha, na ordem do catálogo. */
export const toggleId = (selected: string[], id: string) =>
  selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id];
