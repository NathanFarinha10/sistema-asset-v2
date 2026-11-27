import { z } from 'zod';

import { MANAGER_ISSUES, MANAGER_STATUSES } from '../schemas/manager.schemas';

/** As abas da ficha da gestora (`?ficha=`): só as que se aplicam a uma gestora. */
export const MANAGER_TABS = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'responsaveis', label: 'Responsáveis' },
  { id: 'fundos', label: 'Fundos geridos' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'historico', label: 'Histórico' },
] as const;
export type ManagerTab = (typeof MANAGER_TABS)[number]['id'];

export type ManagerIssueFilter = 'todos' | 'com_pendencia' | (typeof MANAGER_ISSUES)[number];
export type ManagerStatusFilter = 'todas' | (typeof MANAGER_STATUSES)[number];

/**
 * Estado da lista de gestoras na URL: `?busca=`, `?situacao=`, `?pendencia=`, `?gestora=` (painel
 * aberto) e `?ficha=` (a aba; trocar de gestora volta para o resumo).
 */
export interface ManagerListState {
  search: string;
  status: ManagerStatusFilter;
  issue: ManagerIssueFilter;
  openId: string | null;
  tab: ManagerTab;
}

const statusSchema = z.enum(MANAGER_STATUSES);
const issueSchema = z.enum(['com_pendencia', ...MANAGER_ISSUES]);
const uuidSchema = z.uuid();
const tabSchema = z.enum(MANAGER_TABS.map((tab) => tab.id) as [ManagerTab, ...ManagerTab[]]);

/** São poucas gestoras: a lista abre inteira; valor inválido na URL é ignorado. */
export function parseManagerListState(params: Pick<URLSearchParams, 'get'>): ManagerListState {
  const status = statusSchema.safeParse(params.get('situacao'));
  const issue = issueSchema.safeParse(params.get('pendencia'));
  const openId = uuidSchema.safeParse(params.get('gestora'));
  const tab = tabSchema.safeParse(params.get('ficha'));
  return {
    search: (params.get('busca') ?? '').trim().slice(0, 120),
    status: status.success ? status.data : 'todas',
    issue: issue.success ? issue.data : 'todos',
    openId: openId.success ? openId.data : null,
    tab: tab.success ? tab.data : 'resumo',
  };
}

export function withManagerListState(
  current: URLSearchParams,
  change: Partial<ManagerListState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  };
  if (change.search !== undefined) set('busca', change.search.trim());
  if (change.status !== undefined)
    set('situacao', change.status === 'todas' ? null : change.status);
  if (change.issue !== undefined) set('pendencia', change.issue === 'todos' ? null : change.issue);
  if (change.openId !== undefined) {
    set('gestora', change.openId);
    next.delete('ficha');
  }
  if (change.tab !== undefined) set('ficha', change.tab === 'resumo' ? null : change.tab);
  return next;
}

/** O que vai para a API: só o que filtra; o painel aberto e a aba ficam na URL. */
export function toManagerApiQuery(state: ManagerListState): URLSearchParams {
  const query = new URLSearchParams();
  if (state.search) query.set('busca', state.search);
  if (state.status !== 'todas') query.set('situacao', state.status);
  if (state.issue !== 'todos') query.set('pendencia', state.issue);
  return query;
}
