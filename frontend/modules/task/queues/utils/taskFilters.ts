import { z } from 'zod';

import type { QueueItem } from '../schemas/queue.schemas';
import { DUE_BUCKETS, ORIGIN_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '../types/queue.types';

/**
 * Os filtros da lista e do quadro de Minhas tarefas (27/11/2026). Tudo roda sobre os itens que a
 * API já devolveu: a tela só escolhe quais mostrar, não calcula nada. Os filtros de escolha ficam
 * na URL (`?prioridade=`, `?origem=`, `?fila=`, `?mesa=`, `?prazo=`, `?situacao=`); a busca por
 * texto é só da tela. Puro.
 */

export interface TaskFilters {
  /** Texto: título, assunto ou descrição; um número casa também o código exato. */
  q: string;
  prioridade: string;
  origem: string;
  /** A área da fila (o `sem_area` é a tarefa que não está em fila nenhuma). */
  fila: string;
  /** A mesa da etiqueta (o `sem_mesa` é a tarefa sem etiqueta). */
  mesa: string;
  /** A faixa do prazo que a API calcula: atrasado, hoje, próximos dias, depois, sem prazo. */
  prazo: string;
  situacao: string;
}

export const EMPTY_TASK_FILTERS: TaskFilters = {
  q: '',
  prioridade: '',
  origem: '',
  fila: '',
  mesa: '',
  prazo: '',
  situacao: '',
};

export const NO_AREA = 'sem_area';
export const NO_DESK = 'sem_mesa';

/** Os filtros de escolha, na ordem em que aparecem; é também o que vai para a URL. */
export const CHOICE_FILTERS = [
  'prioridade',
  'origem',
  'fila',
  'mesa',
  'prazo',
  'situacao',
] as const;
export type ChoiceFilter = (typeof CHOICE_FILTERS)[number];

const choiceSchema = z.string().regex(/^[a-z0-9_-]{1,60}$/);

/** Os filtros da URL (valor fora do formato vira vazio) e o texto da busca, que a tela guarda. */
export function parseTaskFilters(params: Pick<URLSearchParams, 'get'>, q = ''): TaskFilters {
  const read = (key: ChoiceFilter) => {
    const parsed = choiceSchema.safeParse(params.get(key));
    return parsed.success ? parsed.data : '';
  };
  return {
    q,
    prioridade: read('prioridade'),
    origem: read('origem'),
    fila: read('fila'),
    mesa: read('mesa'),
    prazo: read('prazo'),
    situacao: read('situacao'),
  };
}

/** A URL com os filtros de escolha trocados (vazio tira o parâmetro); o resto não muda. */
export function withTaskFilters(
  current: URLSearchParams,
  change: Partial<Record<ChoiceFilter, string>>
): URLSearchParams {
  const next = new URLSearchParams(current);
  for (const key of CHOICE_FILTERS) {
    const value = change[key];
    if (value === undefined) continue;
    if (value === '') next.delete(key);
    else next.set(key, value);
  }
  return next;
}

/** Quantos filtros estão ligados (a busca conta quando tem texto). */
export const countActiveFilters = (filters: TaskFilters): number =>
  (filters.q.trim() !== '' ? 1 : 0) + CHOICE_FILTERS.filter((key) => filters[key] !== '').length;

/** O código como a tela mostra: só o número (pedido de 27/11/2026, sem o `#`). */
export const taskCodeLabel = (code: number): string => String(code);

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * A busca por texto, sem acento nem maiúscula: no título, no assunto e na descrição. Um número
 * (`84`) casa também o código exato (a tela mostra só o número, e `8` não traz o 84); com `#` na
 * frente (`#84`), casa só o código exato.
 */
export function matchesSearch(item: QueueItem, query: string): boolean {
  const text = query.trim();
  if (text === '') return true;
  if (text.startsWith('#')) return String(item.codigo) === text.slice(1).trim();
  if (/^\d+$/.test(text) && String(item.codigo) === text) return true;
  const haystack = fold([item.titulo, item.assunto.rotulo ?? '', item.descricao ?? ''].join(' '));
  return haystack.includes(fold(text));
}

/** Aplica todos os filtros ligados; os que estão vazios não restringem. */
export function filterTasks(items: QueueItem[], filters: TaskFilters): QueueItem[] {
  return items.filter((item) => {
    if (!matchesSearch(item, filters.q)) return false;
    if (filters.prioridade && item.prioridade !== filters.prioridade) return false;
    if (filters.origem && item.origem !== filters.origem) return false;
    if (filters.fila) {
      if (filters.fila === NO_AREA ? item.area !== null : item.area !== filters.fila) return false;
    }
    if (filters.mesa) {
      if (filters.mesa === NO_DESK) {
        if (item.mesas.length > 0) return false;
      } else if (!item.mesas.some((desk) => desk.slug === filters.mesa)) {
        return false;
      }
    }
    if (filters.prazo && item.faixa_prazo !== filters.prazo) return false;
    if (filters.situacao && item.situacao !== filters.situacao) return false;
    return true;
  });
}

export interface FilterOption {
  id: string;
  label: string;
}

export interface TaskFilterOptions {
  prioridade: FilterOption[];
  origem: FilterOption[];
  fila: FilterOption[];
  mesa: FilterOption[];
  prazo: FilterOption[];
  situacao: FilterOption[];
}

const byLabel = (a: FilterOption, b: FilterOption) => a.label.localeCompare(b.label, 'pt-BR');

/**
 * As opções de cada filtro: prioridade e prazo são sempre as mesmas; origem, área, mesa e situação
 * são as que existem nos itens (não se oferece o que não há), mais "sem área" e "sem mesa" quando
 * há item assim. Um filtro já ligado continua na lista, mesmo que nenhum item o tenha mais.
 */
export function taskFilterOptions(items: QueueItem[], filters: TaskFilters): TaskFilterOptions {
  const unique = (pick: (item: QueueItem) => FilterOption | null, keep: string) => {
    const found = new Map<string, FilterOption>();
    for (const item of items) {
      const option = pick(item);
      if (option) found.set(option.id, option);
    }
    if (keep && !found.has(keep)) found.set(keep, { id: keep, label: keep });
    return [...found.values()].sort(byLabel);
  };
  const withTail = (options: FilterOption[], tail: FilterOption | null) =>
    tail ? [...options, tail] : options;

  const areas = unique(
    (item) => (item.area && item.area_nome ? { id: item.area, label: item.area_nome } : null),
    filters.fila && filters.fila !== NO_AREA ? filters.fila : ''
  );
  const deskMap = new Map<string, FilterOption>();
  for (const item of items) {
    for (const desk of item.mesas) deskMap.set(desk.slug, { id: desk.slug, label: desk.nome });
  }
  if (filters.mesa && filters.mesa !== NO_DESK && !deskMap.has(filters.mesa)) {
    deskMap.set(filters.mesa, { id: filters.mesa, label: filters.mesa });
  }

  return {
    prioridade: Object.entries(PRIORITY_LABELS).map(([id, label]) => ({ id, label })),
    origem: unique(
      (item) => ({ id: item.origem, label: ORIGIN_LABELS[item.origem] ?? item.origem }),
      filters.origem
    ),
    fila: withTail(
      areas,
      items.some((item) => item.area === null) ? { id: NO_AREA, label: 'Sem área' } : null
    ),
    mesa: withTail(
      [...deskMap.values()].sort(byLabel),
      items.some((item) => item.mesas.length === 0) ? { id: NO_DESK, label: 'Sem mesa' } : null
    ),
    prazo: DUE_BUCKETS.map((bucket) => ({ id: bucket.id, label: bucket.label })),
    situacao: unique(
      (item) => ({ id: item.situacao, label: STATUS_LABELS[item.situacao] ?? item.situacao }),
      filters.situacao
    ),
  };
}
