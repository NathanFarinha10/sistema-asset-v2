import { Router } from 'express';

import { evaluateOnPublishedPortfolios } from '@shared/events/controlTriggers';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getBreach,
  getOverview,
  listBreaches,
  listRules,
  listSettings,
  postEndRule,
  postException,
  postRule,
  postRun,
  postSetting,
} from './controllers/complianceController';
import {
  endRuleBodySchema,
  exceptionBodySchema,
  idParamsSchema,
  listBreachesQuerySchema,
  listRulesQuerySchema,
  ruleBodySchema,
  runBodySchema,
  settingBodySchema,
} from './schemas/complianceSchemas';
import { complianceService } from './services/complianceService';

export { breachExceptionExecutor } from './services/complianceService';

// A carteira publicada pela ingestão reavalia o enquadramento dos fundos dela.
evaluateOnPublishedPortfolios('enquadramento', (fundIds, trigger) =>
  complianceService.runAll(null, null, { fundIds, trigger }),
);

/**
 * Operação › Controle › Enquadramento (pacote controle). Todos leem; avaliar, cadastrar e
 * encerrar regra, configurar o fundo e pedir exceção pedem `gerir_enquadramento`. A exceção abre
 * um pedido de aprovação (202): quem pede não aprova.
 */
export const complianceRouter = Router();

const canWrite = [authenticate, requireCapability('gerir_enquadramento')] as const;

complianceRouter.get('/overview', authenticate, getOverview);
complianceRouter.post('/runs', ...canWrite, validateRequest({ body: runBodySchema }), postRun);
complianceRouter.get(
  '/breaches',
  authenticate,
  validateRequest({ query: listBreachesQuerySchema }),
  listBreaches,
);
complianceRouter.get(
  '/breaches/:id',
  authenticate,
  validateRequest({ params: idParamsSchema }),
  getBreach,
);
complianceRouter.post(
  '/breaches/:id/exception',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: exceptionBodySchema }),
  postException,
);
complianceRouter.get(
  '/rules',
  authenticate,
  validateRequest({ query: listRulesQuerySchema }),
  listRules,
);
complianceRouter.post('/rules', ...canWrite, validateRequest({ body: ruleBodySchema }), postRule);
complianceRouter.post(
  '/rules/:id/end',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: endRuleBodySchema }),
  postEndRule,
);
complianceRouter.get('/settings', authenticate, listSettings);
complianceRouter.post(
  '/settings',
  ...canWrite,
  validateRequest({ body: settingBodySchema }),
  postSetting,
);
