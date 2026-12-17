import type { PillTone } from '@/shared/components/ui/Pill';

import type { HistoryEntry } from '../schemas/agenda.schemas';

/** Os filtros do histórico do fundo. */
export const HISTORY_FILTERS = ['todos', 'documentos', 'comunicados', 'agenda'] as const;
export type HistoryFilter = (typeof HISTORY_FILTERS)[number];

export const HISTORY_FILTER_LABELS: Record<HistoryFilter, string> = {
  todos: 'Tudo',
  documentos: 'Regulamentos e contratos',
  comunicados: 'Comunicados e relatórios',
  agenda: 'Eventos da agenda',
};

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
