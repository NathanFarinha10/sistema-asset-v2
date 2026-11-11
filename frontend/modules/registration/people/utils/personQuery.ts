import { z } from 'zod';

import {
  PERSON_KINDS,
  PERSON_ROLES,
  type PersonKind,
  type PersonRole,
} from '../schemas/person.schemas';

export const PERSON_ISSUES = [
  'com_pendencia',
  'sem_documento',
  'sem_papel',
  'kyc_pendente',
  'kyc_vencido',
] as const;
export type PersonIssue = (typeof PERSON_ISSUES)[number];

/** Estado da lista de pessoas na URL: filtros, página e `?pessoa=` (painel). */
export interface PersonListState {
  search: string;
  role: PersonRole | 'todos';
  kind: PersonKind | 'todos';
  issue: PersonIssue | 'todos';
  page: number;
  openId: string | null;
}

export const PAGE_SIZE = 50;

const uuidSchema = z.uuid();

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return allowed.find((item) => item === value) ?? null;
}

export function parsePersonListState(params: Pick<URLSearchParams, 'get'>): PersonListState {
  const openId = uuidSchema.safeParse(params.get('pessoa'));
  const page = Number.parseInt(params.get('pagina') ?? '', 10);
  return {
    search: (params.get('busca') ?? '').trim().slice(0, 120),
    role: pick(params.get('papel'), PERSON_ROLES) ?? 'todos',
    kind: pick(params.get('tipo'), PERSON_KINDS) ?? 'todos',
    issue: pick(params.get('pendencia'), PERSON_ISSUES) ?? 'todos',
    page: Number.isInteger(page) && page > 0 ? page : 1,
    openId: openId.success ? openId.data : null,
  };
}

/**
 * Aplica uma mudança à URL. Qualquer mudança de filtro volta para a página 1, a menos que a
 * própria mudança diga a página.
 */
export function withPersonListState(
  current: URLSearchParams,
  change: Partial<PersonListState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '' || value === 'todos') next.delete(key);
    else next.set(key, value);
  };
  const filterChanged =
    change.search !== undefined ||
    change.role !== undefined ||
    change.kind !== undefined ||
    change.issue !== undefined;
  if (change.search !== undefined) set('busca', change.search.trim());
  if (change.role !== undefined) set('papel', change.role);
  if (change.kind !== undefined) set('tipo', change.kind);
  if (change.issue !== undefined) set('pendencia', change.issue);
  if (change.openId !== undefined) set('pessoa', change.openId);
  if (change.page !== undefined) set('pagina', change.page > 1 ? String(change.page) : null);
  else if (filterChanged) next.delete('pagina');
  return next;
}

export function toPersonApiQuery(state: PersonListState): URLSearchParams {
  const query = new URLSearchParams({ pagina: String(state.page), por_pagina: String(PAGE_SIZE) });
  if (state.search) query.set('busca', state.search);
  if (state.role !== 'todos') query.set('papel', state.role);
  if (state.kind !== 'todos') query.set('tipo', state.kind);
  if (state.issue !== 'todos') query.set('pendencia', state.issue);
  return query;
}
