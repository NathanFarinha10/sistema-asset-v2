import type { RequestHandler } from 'express';

import { env } from '@shared/config/env';
import { AppError } from '@shared/errors';

export const authorize =
  (...required: string[]): RequestHandler =>
  (req, _res, next) => {
    // Modo HighSDK sem autenticação: não há perfil para conferir.
    if (env.authDisabled) {
      next();
      return;
    }

    if (!req.auth) {
      next(new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' }));
      return;
    }

    const userPermissions = req.auth.permissions ?? [];
    const hasAll = required.every((permission) => userPermissions.includes(permission));

    if (!hasAll) {
      next(
        new AppError('Acesso negado', 403, {
          code: 'FORBIDDEN',
          details: { required_permissions: required },
        }),
      );
      return;
    }

    next();
  };
