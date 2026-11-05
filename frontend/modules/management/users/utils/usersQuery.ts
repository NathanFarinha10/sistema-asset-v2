import { z } from 'zod';

import { USER_STATUSES, type UserStatus } from '../schemas/users.schemas';

/**
 * Estado de Gestão › Usuários e acessos na URL: `?busca=`, `?situacao=`, `?usuario=` (painel
 * aberto) e `?convidar=1` (fluxo "Convidar").
 */
export interface UsersState {
  search: string;
  status: UserStatus | 'todos';
  userId: string | null;
  inviting: boolean;
}

const uuid = z.uuid();
const status = z.enum(USER_STATUSES);

export function parseUsersState(params: Pick<URLSearchParams, 'get'>): UsersState {
  const userId = uuid.safeParse(params.get('usuario'));
  const parsedStatus = status.safeParse(params.get('situacao'));
  return {
    search: (params.get('busca') ?? '').trim().slice(0, 120),
    status: parsedStatus.success ? parsedStatus.data : 'todos',
    userId: userId.success ? userId.data : null,
    inviting: params.get('convidar') === '1',
  };
}

export function withUsersState(current: URLSearchParams, change: Partial<UsersState>) {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  };
  if (change.search !== undefined) set('busca', change.search);
  if (change.status !== undefined)
    set('situacao', change.status === 'todos' ? null : change.status);
  if (change.userId !== undefined) set('usuario', change.userId);
  if (change.inviting !== undefined) set('convidar', change.inviting ? '1' : null);
  return next;
}

/** A busca vai para a API como nome ou e-mail, conforme o que foi digitado. */
export function toUsersApiQuery(state: UsersState): URLSearchParams {
  const query = new URLSearchParams({ por_pagina: '100' });
  if (state.search) query.set(state.search.includes('@') ? 'email' : 'nome', state.search);
  if (state.status !== 'todos') query.set('status', state.status);
  return query;
}
