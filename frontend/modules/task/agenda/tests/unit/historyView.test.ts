import { describe, expect, it } from 'vitest';

import type { HistoryEntry } from '../../schemas/agenda.schemas';
import {
  HISTORY_FILTERS,
  HISTORY_STATUS_LABELS,
  historyFilterLabel,
  historyFiltersOf,
  historyStatusTone,
  matchesHistoryFilter,
} from '../../utils/historyView';

const entry = (over: Partial<HistoryEntry>): HistoryEntry => ({
  id: 'x',
  tipo: 'documento',
  data: '2026-03-01',
  titulo: 'Regulamento',
  detalhe: null,
  situacao: 'vigente',
  grupo: 'gestao',
  responsavel: null,
  registrado_em: null,
  observacao: null,
  arquivo: null,
  validade: null,
  ...over,
});

describe('filtros do histórico', () => {
  const regulation = entry({});
  const notice = entry({ grupo: 'comunicado', situacao: 'publicado' });
  const due = entry({ tipo: 'vencimento', grupo: null, situacao: 'cumprida' });
  const created = entry({ tipo: 'evento', grupo: null, situacao: 'criado' });
  const all = [regulation, notice, due, created];

  it('"Tudo" mostra todas as linhas', () => {
    expect(all.filter((e) => matchesHistoryFilter(e, 'todos'))).toHaveLength(4);
  });

  it('cada linha cai em um só filtro além do "Tudo"', () => {
    for (const row of all) {
      const hits = HISTORY_FILTERS.filter((f) => f !== 'todos' && matchesHistoryFilter(row, f));
      expect(hits).toHaveLength(1);
    }
  });

  it('regulamentos e contratos, comunicados e relatórios, e eventos da agenda', () => {
    expect(all.filter((e) => matchesHistoryFilter(e, 'documentos'))).toEqual([regulation]);
    expect(all.filter((e) => matchesHistoryFilter(e, 'comunicados'))).toEqual([notice]);
    expect(all.filter((e) => matchesHistoryFilter(e, 'agenda'))).toEqual([due, created]);
  });
});

describe('filtros por sujeito', () => {
  it('a gestora não tem o filtro de comunicados; fundo e ativo têm os quatro', () => {
    expect(historyFiltersOf('gestora')).toEqual(['todos', 'documentos', 'agenda']);
    expect(historyFiltersOf('fundo')).toEqual(HISTORY_FILTERS);
    expect(historyFiltersOf('ativo')).toEqual(HISTORY_FILTERS);
  });

  it('o rótulo acompanha o vocabulário do sujeito', () => {
    expect(historyFilterLabel('fundo', 'documentos')).toBe('Regulamentos e contratos');
    expect(historyFilterLabel('gestora', 'documentos')).toBe('Documentos');
    expect(historyFilterLabel('ativo', 'comunicados')).toBe('Atas e relatórios');
    for (const kind of ['fundo', 'gestora', 'ativo'] as const) {
      expect(historyFilterLabel(kind, 'agenda')).toBe('Eventos da agenda');
    }
  });
});

describe('situação no histórico', () => {
  it('todas as situações do contrato da API têm rótulo por extenso', () => {
    for (const status of [
      'vigente',
      'a_vencer',
      'sem_validade',
      'vencido',
      'substituido',
      'retirado',
      'publicado',
      'cumprida',
      'cancelada',
      'atrasada',
      'criado',
      'encerrado',
    ]) {
      expect(HISTORY_STATUS_LABELS[status]).toBeTruthy();
    }
    expect(HISTORY_STATUS_LABELS.cumprida).toBe('Finalizada');
  });

  it('terracota para atraso e vencido, dourado para a vencer, discreto para o resto', () => {
    expect(historyStatusTone('atrasada')).toBe('overdue');
    expect(historyStatusTone('vencido')).toBe('overdue');
    expect(historyStatusTone('a_vencer')).toBe('gold');
    expect(historyStatusTone('vigente')).toBe('neutral');
    expect(historyStatusTone('substituido')).toBe('tag');
  });
});
