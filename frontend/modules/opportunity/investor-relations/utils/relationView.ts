import { z } from 'zod';

import type { CsvColumn } from '@/shared/lib/exportCsv';
import type { XlsxColumn } from '@/shared/lib/exportXlsx';
import { normalizeForSearch } from '@/shared/utils/search';

import type { PartyItem, Registry } from '../schemas/relation.schemas';

/**
 * Relações com Investidores na tela (funções puras): as abas e o estado da URL, os filtros dos
 * cadastros e da prospecção, o agrupamento do quadro e as colunas de exportação.
 */

export const RELATION_TABS = [
  { id: 'painel', label: 'Painel' },
  { id: 'prospeccao', label: 'Prospecção' },
  { id: 'parceiros', label: 'Cadastro de Parceiros' },
  { id: 'investidores', label: 'Cadastro de Investidores' },
] as const;
export type RelationTab = (typeof RELATION_TABS)[number]['id'];

export interface RelationState {
  tab: RelationTab;
  partyId: string | null;
}

export function parseRelationState(params: Pick<URLSearchParams, 'get'>): RelationState {
  const parsed = z.uuid().safeParse(params.get('relacao'));
  const tab = params.get('aba');
  return {
    tab: RELATION_TABS.find((t) => t.id === tab)?.id ?? 'painel',
    partyId: parsed.success ? parsed.data : null,
  };
}

/** A aba é do endereço; trocar de aba fecha a relação aberta. */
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
  }
  if (change.partyId !== undefined) set('relacao', change.partyId);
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
  /** O status do funil: aberto, ganho ou perdido. */
  status: string;
  /** A situação no cadastro: ativo ou inativo. */
  situation: string;
}

export const EMPTY_FILTERS: PartyFilters = {
  query: '',
  stage: '',
  institution: '',
  playerType: '',
  area: '',
  classification: '',
  status: '',
  situation: '',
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
      (!f.situation || p.situacao === f.situation) &&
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
    items: parties.filter((p) => (p.etapa && stageIds.includes(p.etapa) ? p.etapa : first) === id),
  }));
}

export const STATUS_LABEL: Record<NonNullable<PartyItem['status']>, string> = {
  aberto: 'Aberto',
  ganho: 'Ganho',
  perdido: 'Perdido',
};

/** Quem tem etapa está (ou esteve) no funil de prospecção. */
export const inFunnel = (p: PartyItem) => p.etapa !== null;

/** Os cadastros: Parceiros reúne distribuidor, prestador e originador; Investidores, o investidor. */
export const REGISTRY_LABEL: Record<Registry, string> = {
  parceiros: 'Parceiros',
  investidores: 'Investidores',
};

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
  { title: 'Cadastro', value: (p) => (p.cadastro ? REGISTRY_LABEL[p.cadastro] : null) },
  { title: 'Situação no cadastro', value: (p) => p.situacao_nome },
  { title: 'Etapa do funil', value: (p) => p.etapa_nome },
  { title: 'Status do funil', value: (p) => (p.status ? STATUS_LABEL[p.status] : null) },
  { title: 'Contatos', value: (p) => p.contatos },
  { title: 'Responsável', value: (p) => p.responsavel?.nome },
  { title: 'Última interação', value: (p) => p.ultima_interacao?.slice(0, 10) },
  { title: 'No cadastro desde', value: (p) => p.no_cadastro_desde?.slice(0, 10) },
  { title: 'Motivo da perda', value: (p) => p.motivo_perda },
  { title: 'Motivo da inativação', value: (p) => p.motivo_inativacao },
];

export const PARTY_XLSX_COLUMNS: XlsxColumn<PartyItem>[] = [
  { title: 'Nome', value: (p) => p.nome, width: 36 },
  { title: 'Documento', value: (p) => p.documento, width: 20 },
  { title: 'Tipo de player', value: (p) => p.tipo_player_nome, width: 20 },
  { title: 'Instituições', value: (p) => names(p.instituicoes), width: 28 },
  { title: 'Áreas de atuação', value: (p) => names(p.areas), width: 28 },
  { title: 'Classificação', value: (p) => p.classificacao_nome, width: 16 },
  {
    title: 'Cadastro',
    value: (p) => (p.cadastro ? REGISTRY_LABEL[p.cadastro] : null),
    width: 16,
  },
  { title: 'Situação no cadastro', value: (p) => p.situacao_nome, width: 20 },
  { title: 'Etapa do funil', value: (p) => p.etapa_nome, width: 20 },
  { title: 'Status do funil', value: (p) => (p.status ? STATUS_LABEL[p.status] : null), width: 16 },
  { title: 'Contatos', value: (p) => p.contatos, kind: 'inteiro', width: 10 },
  { title: 'Responsável', value: (p) => p.responsavel?.nome, width: 24 },
  { title: 'Última interação', value: (p) => p.ultima_interacao?.slice(0, 10), kind: 'data' },
  { title: 'No cadastro desde', value: (p) => p.no_cadastro_desde?.slice(0, 10), kind: 'data' },
  { title: 'Motivo da perda', value: (p) => p.motivo_perda, width: 30 },
  { title: 'Motivo da inativação', value: (p) => p.motivo_inativacao, width: 30 },
];

/** Aberto é neutro, ganho é dourado e perdido é terracota (nunca vermelho). */
export const STATUS_TONE: Record<
  NonNullable<PartyItem['status']>,
  'neutral' | 'gold' | 'overdue'
> = {
  aberto: 'neutral',
  ganho: 'gold',
  perdido: 'overdue',
};

/** A situação no cadastro: ativo é dourado (acento), inativo é neutro; nunca vermelho. */
export const SITUATION_TONE: Record<'ativo' | 'inativo', 'gold' | 'neutral'> = {
  ativo: 'gold',
  inativo: 'neutral',
};

/** Os valores de um catálogo marcados num campo de múltipla escolha, na ordem do catálogo. */
export const toggleId = (selected: string[], id: string) =>
  selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id];
