import type { Request, RequestHandler } from 'express';

import { resolveManagerScope } from '@shared/database/managerScope';
import type { ManagerScope } from '@shared/domain/managerScope';

declare module 'express-serve-static-core' {
  interface Request {
    /** As gestoras que a pessoa enxerga; preenchido por `attachManagerScope`. */
    managerScope?: ManagerScope;
  }
}

const EMPTY_SCOPE: ManagerScope = { userId: '', all: false, managerCnpjs: [] };

/**
 * O escopo de gestoras de quem chamou, resolvido uma vez por requisição. Quem ainda não o tem em
 * `req.managerScope` (a rota não usou `attachManagerScope`) o lê aqui. Sem pessoa autenticada, o
 * escopo é vazio: não enxerga nada de gestora.
 */
export async function getManagerScope(req: Request): Promise<ManagerScope> {
  if (req.managerScope) return req.managerScope;
  req.managerScope = req.auth
    ? await resolveManagerScope(req.auth.userId, req.auth.permissions ?? [])
    : { ...EMPTY_SCOPE };
  return req.managerScope;
}

/**
 * Resolve a que gestoras a pessoa pertence (participação em aberto numa unidade `gestora`, ou
 * o acesso a todas) e deixa o resultado em `req.managerScope`. Vem depois de `authenticate`.
 * Sem pessoa autenticada, o escopo é vazio: não enxerga nada de gestora.
 */
export const attachManagerScope: RequestHandler = async (req, _res, next) => {
  try {
    await getManagerScope(req);
    next();
  } catch (error) {
    next(error);
  }
};
