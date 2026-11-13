import { Router } from 'express';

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
  idParamsSchema,
  runBodySchema,
  scenarioBodySchema,
} from './schemas/riskSchemas';

/**
 * Operação › Controle › Risco (pacote controle). Todos leem; avaliar e cadastrar ou encerrar
 * cenário de stress pedem `gerir_risco`.
 */
export const riskRouter = Router();

const canWrite = [authenticate, requireCapability('gerir_risco')] as const;

riskRouter.get('/overview', authenticate, getOverview);
riskRouter.post('/runs', ...canWrite, validateRequest({ body: runBodySchema }), postRun);
riskRouter.get('/funds/:id', authenticate, validateRequest({ params: idParamsSchema }), getFund);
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
