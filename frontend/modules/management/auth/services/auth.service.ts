import { apiFetch, ApiError } from '@/shared/lib/api';

import { permissionNamesToRoles } from '../roles';
import type {
  ForgotPasswordRequest,
  LoginRequest,
  ResetPasswordRequest,
  SessionUser,
} from '../types/auth.types';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
}

// Lançado quando a API responde 401 numa rota autenticada (sessão expirada).
export class UnauthorizedError extends Error {
  constructor() {
    super('Sessão expirada.');
    this.name = 'UnauthorizedError';
  }
}

interface ApiUser {
  id: string;
  nome: string;
  email: string;
  status?: string;
  telefone?: string | null;
  permissoes?: string[];
}

function toSessionUser(usuario: ApiUser): SessionUser {
  return {
    id: usuario.id,
    email: usuario.email,
    name: usuario.nome,
    roles: permissionNamesToRoles(usuario.permissoes ?? []),
  };
}

export async function login(data: LoginRequest): Promise<SessionUser> {
  const result = await apiFetch<{ usuario: ApiUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: data.email, senha: data.password }),
    fallbackError: 'E-mail ou senha inválidos. Verifique seus dados.',
  });
  return toSessionUser(result.usuario);
}

export async function logout(): Promise<void> {
  try {
    await apiFetch('/auth/logout', { method: 'POST' });
  } catch {
    // mesmo se falhar no servidor, seguimos limpando a sessão local
  }
}

export async function sendForgotPasswordEmail(data: ForgotPasswordRequest): Promise<void> {
  await apiFetch('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email: data.email }),
    fallbackError: 'Não foi possível enviar o e-mail. Tente novamente.',
  });
}

export async function resetPassword(data: ResetPasswordRequest): Promise<void> {
  await apiFetch('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({
      email: data.email,
      codigo: data.code,
      nova_senha: data.newPassword,
    }),
    fallbackError: 'Não foi possível redefinir a senha. Verifique o código.',
  });
}

export async function getMe(): Promise<AuthenticatedUser> {
  try {
    const result = await apiFetch<{ usuario: ApiUser }>('/users/me', { method: 'GET' });
    return { id: result.usuario.id, name: result.usuario.nome, email: result.usuario.email };
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) throw new UnauthorizedError();
    throw err;
  }
}
