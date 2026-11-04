import type { RequestHandler } from 'express';

import { env } from '@shared/config/env';
import { AppError } from '@shared/errors';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const parseOrigin = (value: string | undefined): string | null => {
  if (!value) {
    return null;
  }

  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

/**
 * Mitigação de CSRF para complementar a perda da proteção `SameSite=Lax`
 * agora que o cookie de autenticação é emitido com `SameSite=None`.
 *
 * Em requisições mutadoras (POST/PUT/PATCH/DELETE), exige que o header
 * `Origin` (ou, na ausência dele, o `Referer`) esteja na whitelist definida em
 * `CORS_ORIGIN`. Sem whitelist configurada (cenário típico de desenvolvimento
 * local), a checagem é permissiva — espelhando o comportamento do CORS de
 * refletir a origem da requisição.
 */
export const csrfOriginGuard: RequestHandler = (req, _res, next) => {
  if (!MUTATING_METHODS.has(req.method)) {
    next();
    return;
  }

  const allowedOrigins = env.corsOrigins;

  if (!allowedOrigins || allowedOrigins.length === 0) {
    next();
    return;
  }

  const requestOrigin =
    parseOrigin(req.headers.origin) ??
    parseOrigin(typeof req.headers.referer === 'string' ? req.headers.referer : undefined);

  if (!requestOrigin || !allowedOrigins.includes(requestOrigin)) {
    next(
      new AppError('Origem da requisição não autorizada.', 403, {
        code: 'CSRF_ORIGIN_INVALID',
      }),
    );
    return;
  }

  next();
};
