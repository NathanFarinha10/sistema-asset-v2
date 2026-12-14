import { Router } from 'express';

import { evaluateOnPublishedPortfolios } from '@shared/events/controlTriggers';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getFund,
  getOverview,
  listProfiles,
  postEndProfile,
  postPolicy,
  postProfile,
  postRun,
} from './controllers/liquidityController';
import {
  endProfileBodySchema,
  idParamsSchema,
  policyBodySchema,
  profileBodySchema,
  runBodySchema,
} from './schemas/liquiditySchemas';
import { liquidityService } from './services/liquidityService';

// A carteira publicada pela ingestão reavalia a liquidez dos fundos dela.
evaluateOnPublishedPortfolios('liquidez', (fundIds, trigger) =>
  liquidityService.runAll(null, null, { fundIds, trigger }),
);

/**
 * Operação › Controle › Liquidez (pacote controle). Todos leem; avaliar, gravar a política de caixa e o
 * perfil de liquidez de um instrumento pedem `gerir_liquidez`. A fila de resgates é a captação lançada
 * em Carteira › Movimentações.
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
