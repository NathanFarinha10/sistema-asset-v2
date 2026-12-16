import { apiFetch } from '@/shared/lib/api';

import {
  inviteFormSchema,
  permissionListResponseSchema,
  userListResponseSchema,
  userResponseSchema,
  type InviteForm,
  type PermissionView,
  type UserList,
  type UserStatus,
  type UserView,
} from '../schemas/users.schemas';

export async function listUsers(query: URLSearchParams): Promise<UserList> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`/users${suffix}`, {
    fallbackError: 'Não foi possível carregar os usuários.',
  });
  return userListResponseSchema.parse(body);
}

export async function listPermissions(): Promise<PermissionView[]> {
  const body = await apiFetch<unknown>('/permissions', {
    fallbackError: 'Não foi possível carregar as atribuições.',
  });
  return permissionListResponseSchema.parse(body).permissoes;
}

/** Convida: a API cria a pessoa e manda a senha provisória por e-mail. */
export async function inviteUser(form: InviteForm): Promise<UserView> {
  const body = await apiFetch<unknown>('/users', {
    method: 'POST',
    body: JSON.stringify(inviteFormSchema.parse(form)),
    fallbackError: 'Não foi possível convidar.',
  });
  return userResponseSchema.parse(body).usuario;
}

export async function updateUser(
  id: string,
  change: { nome?: string; status?: UserStatus; todas_as_gestoras?: boolean }
): Promise<UserView> {
  const body = await apiFetch<unknown>(`/users/${id}`, {
    method: 'PUT',
    body: JSON.stringify(change),
    fallbackError: 'Não foi possível salvar.',
  });
  return userResponseSchema.parse(body).usuario;
}

export async function setRole(userId: string, permissionId: string, on: boolean): Promise<void> {
  await apiFetch<unknown>(`/users/${userId}/permissions/${permissionId}`, {
    method: on ? 'POST' : 'DELETE',
    fallbackError: on
      ? 'Não foi possível dar a atribuição.'
      : 'Não foi possível tirar a atribuição.',
  });
}

export async function setArea(userId: string, areaSlug: string, on: boolean): Promise<void> {
  await apiFetch<unknown>(`/users/${userId}/areas/${areaSlug}`, {
    method: on ? 'POST' : 'DELETE',
    fallbackError: on ? 'Não foi possível pôr na área.' : 'Não foi possível tirar da área.',
  });
}
