import type { Request, RequestHandler } from 'express';

import { recordAuditEvent } from '@shared/database/auditLog';
import { ACCESS_ACTIONS, type AccessAction } from '@shared/domain/auditAccess';
import {
  AUTH_COOKIE_NAME,
  buildAuthCookieOptions,
  buildClearAuthCookieOptions,
} from '@shared/utils/authCookie';
import { verifyAuthToken } from '@shared/utils/jwt';

import { authService } from '../services/authService';
import type { AuthenticatedUser } from '../types/auth.types';

/**
 * Registra um acesso na trilha de auditoria. Nunca guarda a senha nem o código: só o e-mail
 * informado, o resultado e a origem. A gravação não derruba o pedido.
 */
const recordAccess = (
  req: Request,
  action: AccessAction,
  who: { userId?: string | null; email?: string | null },
  outcome: 'ok' | 'recusada' = 'ok',
) =>
  recordAuditEvent({
    kind: 'acesso',
    userId: who.userId ?? null,
    actorEmail: who.email ?? null,
    action,
    summary: ACCESS_ACTIONS[action],
    area: 'auth',
    entity: null,
    entityId: null,
    statusCode: null,
    outcome,
    ip: req.ip ?? null,
  });

const emailOf = (req: Request): string | null =>
  typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : null;

const toUserResponse = (user: AuthenticatedUser) => ({
  id: user.id,
  nome: user.name,
  email: user.email,
  status: user.status,
  telefone: user.phone ?? null,
  ultimo_login: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
  criado_em: user.createdAt.toISOString(),
  permissoes: user.permissions,
});

export const login: RequestHandler = async (req, res, next) => {
  try {
    const result = await authService.login({
      email: req.body.email,
      password: req.body.senha,
    });

    res.cookie(AUTH_COOKIE_NAME, result.token, buildAuthCookieOptions(result.expiresAt));

    await recordAccess(req, 'login', { userId: result.user.id, email: result.user.email });

    res.status(200).json({
      expira_em: result.expiresAt.toISOString(),
      usuario: toUserResponse(result.user),
    });
  } catch (error) {
    await recordAccess(req, 'login_recusado', { email: emailOf(req) }, 'recusada');
    next(error);
  }
};

export const logout: RequestHandler = async (req, res, next) => {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    res.clearCookie(AUTH_COOKIE_NAME, buildClearAuthCookieOptions());

    // Sai quem tem sessão: sem token válido não há quem registrar.
    if (typeof token === 'string') {
      try {
        const payload = verifyAuthToken(token);
        await recordAccess(req, 'logout', { userId: payload.sub, email: payload.email });
      } catch {
        // Token vencido ou inválido: a saída segue, sem registro de pessoa.
      }
    }

    res.status(200).json({ mensagem: 'Logout realizado com sucesso.' });
  } catch (error) {
    next(error);
  }
};

export const forgotPassword: RequestHandler = async (req, res, next) => {
  try {
    const result = await authService.requestPasswordReset({ email: req.body.email });

    await recordAccess(req, 'senha_codigo', { email: emailOf(req) });

    res.status(200).json({ mensagem: result.message });
  } catch (error) {
    next(error);
  }
};

export const resetPassword: RequestHandler = async (req, res, next) => {
  try {
    await authService.resetPassword({
      email: req.body.email,
      code: req.body.codigo,
      newPassword: req.body.nova_senha,
    });

    await recordAccess(req, 'senha_redefinida', { email: emailOf(req) });

    res.status(200).json({ mensagem: 'Senha redefinida com sucesso.' });
  } catch (error) {
    next(error);
  }
};
