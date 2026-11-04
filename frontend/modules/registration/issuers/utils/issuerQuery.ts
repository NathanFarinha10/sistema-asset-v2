import { z } from 'zod';

/** Estado da lista de emissores na URL: `?busca=`, `?pendencia=`, `?emissor=` (painel). */
export interface IssuerListState {
  search: string;
  issue: 'todos' | 'sem_nome';
  openId: string | null;
}

const uuidSchema = z.uuid();

export function parseIssuerListState(params: Pick<URLSearchParams, 'get'>): IssuerListState {
  const openId = uuidSchema.safeParse(params.get('emissor'));
  return {
    search: (params.get('busca') ?? '').trim().slice(0, 120),
    issue: params.get('pendencia') === 'sem_nome' ? 'sem_nome' : 'todos',
    openId: openId.success ? openId.data : null,
  };
}

export function withIssuerListState(
  current: URLSearchParams,
  change: Partial<IssuerListState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  };
  if (change.search !== undefined) set('busca', change.search.trim());
  if (change.issue !== undefined) set('pendencia', change.issue === 'todos' ? null : change.issue);
  if (change.openId !== undefined) set('emissor', change.openId);
  return next;
}

export function toIssuerApiQuery(
  state: IssuerListState,
  context: { referenceDate: string | null; knownAt: string | null }
): URLSearchParams {
  const query = new URLSearchParams();
  if (state.search) query.set('busca', state.search);
  if (state.issue !== 'todos') query.set('pendencia', state.issue);
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  return query;
}
