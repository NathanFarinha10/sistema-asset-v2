import type { RequestHandler } from 'express';

import { env } from '@shared/config/env';
import { AppError } from '@shared/errors';
import { AUTH_COOKIE_NAME, DEV_SECOND_USER, DEV_USER_COOKIE } from '@shared/utils/authCookie';
import { verifyAuthToken } from '@shared/utils/jwt';

/**
 * Usuário fixo injetado quando `AUTH_DISABLED=true`. Recebe `Administrador`
 * porque é a única permissão exigida pelas rotas — assim nenhuma delas barra e
 * o recorte por área (`resolveAreaScope`) devolve `null`, enxergando tudo — e
 * `Desenvolvimento`, o papel do Painel de Desenvolvimento.
 */
const DEV_PERMISSIONS = ['Administrador', 'Desenvolvimento'];

export const authenticate: RequestHandler = (req, _res, next) => {
  if (env.authDisabled) {
    // Dois usuários fixos, para o segundo olho poder ser testado: o cookie escolhe qual.
    const second = req.cookies?.[DEV_USER_COOKIE] === DEV_SECOND_USER;
    req.auth = {
      userId: second ? env.devSecondUserId : env.devUserId,
      email: second ? env.devSecondUserEmail : env.devUserEmail,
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
