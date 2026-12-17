import type { PillTone } from '@/shared/components/ui/Pill';

import type { HistoryEntry, SubjectKind } from '../schemas/agenda.schemas';

/** Os filtros do histórico. */
export const HISTORY_FILTERS = ['todos', 'documentos', 'comunicados', 'agenda'] as const;
export type HistoryFilter = (typeof HISTORY_FILTERS)[number];

/** O nome de cada filtro muda com o sujeito: o que é "documento" e "comunicado" difere. */
const HISTORY_FILTER_LABELS: Record<SubjectKind, Record<HistoryFilter, string>> = {
  fundo: {
    todos: 'Tudo',
    documentos: 'Regulamentos e contratos',
    comunicados: 'Comunicados e relatórios',
    agenda: 'Eventos da agenda',
  },
  gestora: {
    todos: 'Tudo',
    documentos: 'Documentos',
    comunicados: 'Comunicados',
    agenda: 'Eventos da agenda',
  },
  ativo: {
    todos: 'Tudo',
    documentos: 'Contratos, laudos e garantias',
    comunicados: 'Atas e relatórios',
    agenda: 'Eventos da agenda',
  },
};

export const historyFilterLabel = (kind: SubjectKind, filter: HistoryFilter): string =>
  HISTORY_FILTER_LABELS[kind][filter];

/**
 * Os filtros que o sujeito usa: o documento da gestora é todo de gestão, então não há o filtro de
 * comunicados.
 */
export const historyFiltersOf = (kind: SubjectKind): readonly HistoryFilter[] =>
  kind === 'gestora'
    ? HISTORY_FILTERS.filter((filter) => filter !== 'comunicados')
    : HISTORY_FILTERS;

/** A linha entra neste filtro? "Tudo" aceita qualquer uma. */
export function matchesHistoryFilter(entry: HistoryEntry, filter: HistoryFilter): boolean {
  switch (filter) {
    case 'todos':
      return true;
    case 'documentos':
      return entry.tipo === 'documento' && entry.grupo === 'gestao';
    case 'comunicados':
      return entry.tipo === 'documento' && entry.grupo === 'comunicado';
    case 'agenda':
      return entry.tipo !== 'documento';
  }
}

export const HISTORY_KIND_LABELS: Record<HistoryEntry['tipo'], string> = {
  documento: 'Documento',
  vencimento: 'Vencimento',
  evento: 'Evento',
};

/** A situação por extenso: do documento, do vencimento ou do evento. */
export const HISTORY_STATUS_LABELS: Record<string, string> = {
  vigente: 'Vigente',
  a_vencer: 'A vencer',
  sem_validade: 'Vigente',
  vencido: 'Vencido',
  substituido: 'Substituído',
  retirado: 'Retirado',
  publicado: 'Publicado',
  cumprida: 'Finalizada',
  cancelada: 'Cancelada',
  atrasada: 'Atrasada',
  criado: 'Criado',
  encerrado: 'Encerrado',
};

/** O que merece cor: atraso e vencimento em terracota, o que está acabando em dourado. */
export function historyStatusTone(status: string): PillTone {
  if (status === 'atrasada' || status === 'vencido') return 'overdue';
  if (status === 'a_vencer') return 'gold';
  if (status === 'vigente' || status === 'sem_validade') return 'neutral';
  return 'tag';
}
