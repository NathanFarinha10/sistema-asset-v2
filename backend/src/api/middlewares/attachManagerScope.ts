import type { RequestHandler } from 'express';

import { resolveManagerScope } from '@shared/database/managerScope';
import type { ManagerScope } from '@shared/domain/managerScope';

declare module 'express-serve-static-core' {
  interface Request {
    /** As gestoras que a pessoa enxerga; preenchido por `attachManagerScope`. */
    managerScope?: ManagerScope;
  }
}

/**
 * Resolve a que gestoras a pessoa pertence (participação em aberto numa unidade `gestora`, ou
 * o acesso a todas) e deixa o resultado em `req.managerScope`. Vem depois de `authenticate`.
 * Sem pessoa autenticada, o escopo é vazio: não enxerga nada de gestora.
 */
export const attachManagerScope: RequestHandler = async (req, _res, next) => {
  try {
    req.managerScope = req.auth
      ? await resolveManagerScope(req.auth.userId, req.auth.permissions ?? [])
      : { userId: '', all: false, managerCnpjs: [] };
    next();
  } catch (error) {
    next(error);
  }
};
