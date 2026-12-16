import { Router } from 'express';

import { evaluateOnPublishedPortfolios } from '@shared/events/controlTriggers';

import {
  attachManagerScope,
  authenticate,
  guardFundScope,
  requireCapability,
  validateRequest,
} from '../../../api/middlewares';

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
 * Gestão › Controle › Risco (pacote controle). Todos leem; avaliar e cadastrar ou encerrar
 * cenário de stress pedem `gerir_risco`.
 *
 * Escopo por gestora (ADR 0006, adendo de 16/12/2026): o risco é medido por fundo, então a pessoa
 * só vê e avalia os fundos da gestora dela (o total por cenário soma só eles). O `:id` e o
 * `fundo_id` passam pela guarda. O cenário de stress é catálogo da casa e fica aberto.
 */
export const riskRouter = Router();

const canRead = [authenticate, attachManagerScope] as const;
const canWrite = [authenticate, requireCapability('gerir_risco'), attachManagerScope] as const;

riskRouter.get('/overview', ...canRead, getOverview);
riskRouter.post(
  '/runs',
  ...canWrite,
  guardFundScope({ body: ['fundo_id'] }),
  validateRequest({ body: runBodySchema }),
  postRun,
);
riskRouter.get(
  '/funds/:id',
  ...canRead,
  guardFundScope({ params: ['id'] }),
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
