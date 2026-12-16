import type { RequestHandler } from 'express';

import type { ManagerScope } from '@shared/domain/managerScope';

import { getManagerScope } from '../../../../api/middlewares';
import { realEstateService } from '../services/realEstateService';

/**
 * Escopo por gestora nas rotas que citam um imóvel, uma proposta ou um fato: o recurso é resolvido
 * até o fundo dono e conferido antes de o controller agir. O que não existe passa (a rota responde
 * 404); o de fundo fora do escopo é recusado com 403 `FORA_DA_GESTORA`.
 *
 * Embrulha o controller em vez de entrar na cadeia da rota: cada rota continua com um único
 * controller no fim (o teste das rotas confere isso).
 */
const scoped =
  (key: string, check: (id: string, scope: ManagerScope) => Promise<void>) =>
  <P extends Record<string, string>>(handler: RequestHandler<P>): RequestHandler<P> =>
  async (req, res, next) => {
    try {
      await check(req.params[key], await getManagerScope(req));
    } catch (error) {
      next(error);
      return;
    }
    await handler(req, res, next);
  };

/** Rotas de `/properties/:id/...`. */
export const inPropertyScope = scoped('id', (id, scope) =>
  realEstateService.assertPropertyInScope(id, scope),
);

/** Rotas de `/proposals/:proposalId/...`. */
export const inProposalScope = scoped('proposalId', (id, scope) =>
  realEstateService.assertProposalInScope(id, scope),
);

/** Rotas de `/events/:eventId/...`. */
export const inEventScope = scoped('eventId', (id, scope) =>
  realEstateService.assertEventInScope(id, scope),
);
