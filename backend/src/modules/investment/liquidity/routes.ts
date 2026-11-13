import { Router } from 'express';

import { evaluateOnPublishedPortfolios } from '@shared/events/controlTriggers';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getFund,
  getOverview,
  getSuggestion,
  listProfiles,
  listRedemptions,
  postCancel,
  postEndProfile,
  postPolicy,
  postProfile,
  postRedemption,
  postRun,
  postSettle,
} from './controllers/liquidityController';
import {
  cancelBodySchema,
  endProfileBodySchema,
  idParamsSchema,
  listRedemptionsQuerySchema,
  policyBodySchema,
  profileBodySchema,
  redemptionBodySchema,
  runBodySchema,
  settleBodySchema,
  suggestQuerySchema,
} from './schemas/liquiditySchemas';
import { liquidityService } from './services/liquidityService';

// A carteira publicada pela ingestão reavalia a liquidez dos fundos dela.
evaluateOnPublishedPortfolios('liquidez', (fundIds, trigger) =>
  liquidityService.runAll(null, null, { fundIds, trigger }),
);

/**
 * Operação › Controle › Liquidez (pacote controle). Todos leem; avaliar, lançar, liquidar e
 * cancelar resgate, gravar a política de caixa e o perfil de liquidez de um instrumento pedem
 * `gerir_liquidez`.
 */
export const liquidityRouter = Router();

const canWrite = [authenticate, requireCapability('gerir_liquidez')] as const;

liquidityRouter.get('/overview', authenticate, getOverview);
liquidityRouter.post('/runs', ...canWrite, validateRequest({ body: runBodySchema }), postRun);
liquidityRouter.get(
  '/funds/:id',
  authenticate,
  validateRequest({ params: idParamsSchema }),
  getFund,
);
liquidityRouter.get(
  '/funds/:id/suggested-dates',
  authenticate,
  validateRequest({ params: idParamsSchema, query: suggestQuerySchema }),
  getSuggestion,
);
liquidityRouter.get(
  '/redemptions',
  authenticate,
  validateRequest({ query: listRedemptionsQuerySchema }),
  listRedemptions,
);
liquidityRouter.post(
  '/redemptions',
  ...canWrite,
  validateRequest({ body: redemptionBodySchema }),
  postRedemption,
);
liquidityRouter.post(
  '/redemptions/:id/settle',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: settleBodySchema }),
  postSettle,
);
liquidityRouter.post(
  '/redemptions/:id/cancel',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: cancelBodySchema }),
  postCancel,
);
liquidityRouter.post(
  '/policies',
  ...canWrite,
  validateRequest({ body: policyBodySchema }),
  postPolicy,
);
liquidityRouter.get('/profiles', authenticate, listProfiles);
liquidityRouter.post(
  '/profiles',
  ...canWrite,
  validateRequest({ body: profileBodySchema }),
  postProfile,
);
liquidityRouter.post(
  '/profiles/:id/end',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: endProfileBodySchema }),
  postEndProfile,
);
