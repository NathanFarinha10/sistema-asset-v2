import type { RequestHandler } from 'express';

import { env } from '@shared/config/env';
import {
  CAPABILITY_LABELS,
  hasCapability,
  rolesWithCapability,
  type Capability,
} from '@shared/domain/capabilities';
import { AppError } from '@shared/errors';

/**
 * Rota de escrita que pede uma capacidade (`shared/domain/capabilities.ts`): passa quem tem
 * qualquer um dos papéis dela. Vem depois de `authenticate`.
 */
export const requireCapability =
  (capability: Capability): RequestHandler =>
  (req, _res, next) => {
    // Modo HighSDK sem autenticação: não há papel para conferir.
    if (env.authDisabled) {
      next();
      return;
    }
    if (!req.auth) {
      next(new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' }));
      return;
    }
    if (!hasCapability(req.auth.permissions ?? [], capability, req.auth.userId)) {
      next(
        new AppError(
          `Seu papel não permite ${CAPABILITY_LABELS[capability]}. Fale com o Administrador.`,
          403,
          {
            code: 'SEM_PERMISSAO',
            details: { capacidade: capability, papeis: rolesWithCapability(capability) },
          },
        ),
      );
      return;
    }
    next();
  };
