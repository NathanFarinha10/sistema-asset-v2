import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import type { ManagerOwnedKind } from '../repositories/scopeRepository';
import { managerScopeService } from '../services/managerScopeService';

/**
 * A guarda das rotas de uma gestora (escopo por gestora): o `:id` é o da unidade `gestora`, de um
 * responsável ou de um documento dela. Resolve a gestora dona e confere que a pessoa é membro dela
 * (ou vê todas). Fora disso, 403 `FORA_DA_GESTORA`. Vem depois de `authenticate`.
 */
export const guardManagerOf =
  (kind: ManagerOwnedKind, param = 'id'): RequestHandler =>
  async (req, _res, next) => {
    try {
      await managerScopeService.assertOwned(
        await getManagerScope(req),
        kind,
        String(req.params[param] ?? ''),
      );
      next();
    } catch (error) {
      next(error);
    }
  };
