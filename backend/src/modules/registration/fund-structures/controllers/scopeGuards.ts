import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import type { FundOwnedKind } from '../repositories/scopeRepository';
import { fundScopeService } from '../services/fundScopeService';

/**
 * A guarda das rotas cujo `:id` não é o do fundo, e sim de um recurso dele (subclasse, taxa,
 * prestador, documento, correspondência): resolve o fundo dono e confere a gestora da pessoa.
 * Fora dela, 403 `FORA_DA_GESTORA`. Vem depois de `authenticate`.
 */
export const guardFundOf =
  (kind: FundOwnedKind, param = 'id'): RequestHandler =>
  async (req, _res, next) => {
    try {
      await fundScopeService.assertOwned(
        await getManagerScope(req),
        kind,
        String(req.params[param] ?? ''),
      );
      next();
    } catch (error) {
      next(error);
    }
  };
