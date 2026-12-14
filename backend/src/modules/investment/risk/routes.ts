import { Router } from 'express';

import { evaluateOnPublishedPortfolios } from '@shared/events/controlTriggers';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getFund,
  getOverview,
  listScenarios,
  postEndScenario,
  postRun,
  postScenario,
} from './controllers/riskController';
import {
  endScenarioBodySchema,
  fundQuerySchema,
  idParamsSchema,
  runBodySchema,
  scenarioBodySchema,
} from './schemas/riskSchemas';
import { riskService } from './services/riskService';

// A carteira publicada pela ingestão reavalia o risco dos fundos dela.
evaluateOnPublishedPortfolios('risco', (fundIds, trigger) =>
  riskService.runAll(null, null, { fundIds, trigger }),
);

/**
 * Operação › Controle › Risco (pacote controle). Todos leem; avaliar e cadastrar ou encerrar
 * cenário de stress pedem `gerir_risco`.
 */
export const riskRouter = Router();

const canWrite = [authenticate, requireCapability('gerir_risco')] as const;

riskRouter.get('/overview', authenticate, getOverview);
riskRouter.post('/runs', ...canWrite, validateRequest({ body: runBodySchema }), postRun);
riskRouter.get(
  '/funds/:id',
  authenticate,
  validateRequest({ params: idParamsSchema, query: fundQuerySchema }),
  getFund,
);
riskRouter.get('/scenarios', authenticate, listScenarios);
riskRouter.post(
  '/scenarios',
  ...canWrite,
  validateRequest({ body: scenarioBodySchema }),
  postScenario,
);
riskRouter.post(
  '/scenarios/:id/end',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: endScenarioBodySchema }),
  postEndScenario,
);
