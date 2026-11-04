import type { RequestHandler } from 'express';

import { env } from '@shared/config/env';
import { AppError } from '@shared/errors';
import { AUTH_COOKIE_NAME } from '@shared/utils/authCookie';
import { verifyAuthToken } from '@shared/utils/jwt';

/**
 * Usuário fixo injetado quando `AUTH_DISABLED=true`. Recebe `Administrador`
 * porque é a única permissão exigida pelas rotas — assim nenhuma delas barra e
 * o recorte por área (`resolveAreaScope`) devolve `null`, enxergando tudo.
 */
const DEV_PERMISSIONS = ['Administrador'];

export const authenticate: RequestHandler = (req, _res, next) => {
  if (env.authDisabled) {
    req.auth = {
      userId: env.devUserId,
      email: env.devUserEmail,
      permissions: DEV_PERMISSIONS,
    };
    next();
    return;
  }

  const token = req.cookies?.[AUTH_COOKIE_NAME];

  if (!token || typeof token !== 'string') {
    next(
      new AppError('Token de autenticação não informado', 401, {
        code: 'AUTH_TOKEN_MISSING',
      }),
    );
    return;
  }

  try {
    const payload = verifyAuthToken(token);

    req.auth = {
      userId: payload.sub,
      email: payload.email,
      permissions: payload.permissions,
    };
    next();
  } catch (error) {
    next(error);
  }
};
