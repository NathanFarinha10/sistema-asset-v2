import { z } from 'zod';

import { INSTRUMENT_CATEGORIES, QUALITY_ISSUES, type IssueFilter } from '../types/instrument.types';

/**
 * O estado da lista mora na URL (ADR 0009): `?busca=`, `?categoria=`, `?pendencia=`,
 * `?pagina=` e `?instrumento=` (o painel aberto). Copiar o link reproduz a tela.
 */
/** As abas da ficha do instrumento no painel (`?ficha=`). */
export const RECORD_TABS = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'caracteristicas', label: 'Características' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'identificadores', label: 'Identificadores' },
  { id: 'historico', label: 'Histórico' },
] as const;
export type RecordTab = (typeof RECORD_TABS)[number]['id'];

export interface CatalogState {
  search: string;
  category: string | null;
  issue: IssueFilter;
  page: number;
  /** Instrumento aberto no painel lateral. */
  openId: string | null;
  /** A aba da ficha aberta; trocar de instrumento volta para o resumo. */
  tab: RecordTab;
}

type ParamSource = Pick<URLSearchParams, 'get'>;

const categorySet = new Set<string>(INSTRUMENT_CATEGORIES);
const issueSchema = z.enum(['todos', 'com_pendencia', ...QUALITY_ISSUES]);
const pageSchema = z.coerce.number().int().min(1);
const uuidSchema = z.uuid();
const tabSchema = z.enum(RECORD_TABS.map((tab) => tab.id) as [RecordTab, ...RecordTab[]]);

/** Lê o estado da URL. Valor inválido é ignorado, nunca vira erro na tela. */
export function parseCatalogState(params: ParamSource): CatalogState {
  const category = params.get('categoria');
  const issue = issueSchema.safeParse(params.get('pendencia'));
  const page = pageSchema.safeParse(params.get('pagina'));
  const openId = uuidSchema.safeParse(params.get('instrumento'));
  const tab = tabSchema.safeParse(params.get('ficha'));
  return {
    tab: tab.success ? tab.data : 'resumo',
    search: (params.get('busca') ?? '').trim().slice(0, 120),
    category: category && categorySet.has(category) ? category : null,
    // A seção abre em "todos" (pedido do usuário de 16/11/2026); o analista filtra depois.
    issue: issue.success ? issue.data : 'todos',
    page: page.success ? page.data : 1,
    openId: openId.success ? openId.data : null,
  };
}

/**
 * Atualiza o estado na query atual, preservando o contexto da faixa (`data`, `conhecido`,
 * `mesa`). Trocar busca, categoria ou pendência volta para a página 1.
 */
export function withCatalogState(
  current: URLSearchParams,
  change: Partial<CatalogState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  };
  if (change.search !== undefined) set('busca', change.search.trim());
  if (change.category !== undefined) set('categoria', change.category);
  if (change.issue !== undefined) set('pendencia', change.issue === 'todos' ? null : change.issue);
  const resetsPage =
    change.search !== undefined || change.category !== undefined || change.issue !== undefined;
  if (change.page !== undefined) set('pagina', change.page > 1 ? String(change.page) : null);
  else if (resetsPage) next.delete('pagina');
  if (change.openId !== undefined) {
    set('instrumento', change.openId);
    next.delete('ficha');
  }
  if (change.tab !== undefined) set('ficha', change.tab === 'resumo' ? null : change.tab);
  return next;
}

/** A query da API para o estado da tela e o contexto da URL. */
export function toApiQuery(
  state: CatalogState,
  context: { referenceDate: string | null; knownAt: string | null; desk: string | null }
): URLSearchParams {
  const query = new URLSearchParams();
  if (state.search) query.set('busca', state.search);
  if (state.category) query.set('categoria', state.category);
  if (state.issue !== 'todos') query.set('pendencia', state.issue);
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  if (context.desk) query.set('mesa', context.desk);
  query.set('pagina', String(state.page));
  query.set('por_pagina', '100');
  return query;
}
