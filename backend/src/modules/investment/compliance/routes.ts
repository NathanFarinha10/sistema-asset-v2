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
 * Gestão › Controle › Enquadramento (pacote controle). Todos leem; avaliar, cadastrar e
 * encerrar regra, configurar o fundo e pedir exceção pedem `gerir_enquadramento`. A exceção abre
 * um pedido de aprovação (202): quem pede não aprova.
 *
 * Escopo por gestora (ADR 0006, adendo de 16/12/2026): o enquadramento é de um fundo, então a
 * pessoa só vê e age nos fundos da gestora dela. O id de fundo no corpo ou na query passa pela
 * guarda; o id de rompimento ou de regra tem o fundo resolvido no service; as listas só devolvem
 * os fundos do escopo. Quem vê todas as gestoras não tem filtro.
 */
export const complianceRouter = Router();

const canRead = [authenticate, attachManagerScope] as const;
const canWrite = [
  authenticate,
  requireCapability('gerir_enquadramento'),
  attachManagerScope,
] as const;

complianceRouter.get('/overview', ...canRead, getOverview);
complianceRouter.post(
  '/runs',
  ...canWrite,
  guardFundScope({ body: ['fundo_id'] }),
  validateRequest({ body: runBodySchema }),
  postRun,
);
complianceRouter.get(
  '/breaches',
  ...canRead,
  guardFundScope({ query: ['fundo_id'] }),
  validateRequest({ query: listBreachesQuerySchema }),
  listBreaches,
);
complianceRouter.get(
  '/breaches/:id',
  ...canRead,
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
  ...canRead,
  guardFundScope({ query: ['fundo_id'] }),
  validateRequest({ query: listRulesQuerySchema }),
  listRules,
);
complianceRouter.post(
  '/rules',
  ...canWrite,
  guardFundScope({ body: ['fundo_id'] }),
  validateRequest({ body: ruleBodySchema }),
  postRule,
);
complianceRouter.post(
  '/rules/:id/end',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: endRuleBodySchema }),
  postEndRule,
);
complianceRouter.get('/settings', ...canRead, listSettings);
complianceRouter.post(
  '/settings',
  ...canWrite,
  guardFundScope({ body: ['fundo_id'] }),
  validateRequest({ body: settingBodySchema }),
  postSetting,
);
