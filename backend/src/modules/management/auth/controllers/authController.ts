import type { RequestHandler } from 'express';

import {
  AUTH_COOKIE_NAME,
  buildAuthCookieOptions,
  buildClearAuthCookieOptions,
} from '@shared/utils/authCookie';

import { authService } from '../services/authService';
import type { AuthenticatedUser } from '../types/auth.types';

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

    res.status(200).json({
      expira_em: result.expiresAt.toISOString(),
      usuario: toUserResponse(result.user),
    });
  } catch (error) {
    next(error);
  }
};

export const logout: RequestHandler = (_req, res, next) => {
  try {
    res.clearCookie(AUTH_COOKIE_NAME, buildClearAuthCookieOptions());

    res.status(200).json({ mensagem: 'Logout realizado com sucesso.' });
  } catch (error) {
    next(error);
  }
};

export const forgotPassword: RequestHandler = async (req, res, next) => {
  try {
    const result = await authService.requestPasswordReset({ email: req.body.email });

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

    res.status(200).json({ mensagem: 'Senha redefinida com sucesso.' });
  } catch (error) {
    next(error);
  }
};
