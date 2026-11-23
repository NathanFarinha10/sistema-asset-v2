import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getBreak,
  getInvestigation,
  getOverview,
  listBreaks,
  postCause,
  postJustify,
  postRun,
  postSyncFiles,
  postTicket,
} from './controllers/reconciliationController';
import {
  breakIdParamsSchema,
  causeBodySchema,
  investigationQuerySchema,
  justifyBodySchema,
  listBreaksQuerySchema,
  runBodySchema,
  ticketBodySchema,
} from './schemas/reconciliationSchemas';

export { breakJustificationExecutor } from './services/reconciliationService';
export { reconcile as compareDailyPortfolios } from './utils/reconcile';
export { RECONCILIATION_POLICY as DAILY_COMPARISON_POLICY } from './utils/policy';

/**
 * Operação › Backoffice › Reconciliação (pacote reconciliacao). Todos leem; reconciliar, apontar
 * causa, registrar chamado e pedir justificativa pedem `reconciliar`. Justificar abre um pedido
 * de aprovação (202): quem pede não aprova.
 */
export const reconciliationRouter = Router();

const canWrite = [authenticate, requireCapability('reconciliar')] as const;

reconciliationRouter.get('/overview', authenticate, getOverview);
reconciliationRouter.post('/runs', ...canWrite, validateRequest({ body: runBodySchema }), postRun);
reconciliationRouter.post('/file-checks', ...canWrite, postSyncFiles);
reconciliationRouter.get(
  '/investigation',
  authenticate,
  validateRequest({ query: investigationQuerySchema }),
  getInvestigation,
);
reconciliationRouter.get(
  '/breaks',
  authenticate,
  validateRequest({ query: listBreaksQuerySchema }),
  listBreaks,
);
reconciliationRouter.get(
  '/breaks/:id',
  authenticate,
  validateRequest({ params: breakIdParamsSchema }),
  getBreak,
);
reconciliationRouter.post(
  '/breaks/:id/cause',
  ...canWrite,
  validateRequest({ params: breakIdParamsSchema, body: causeBodySchema }),
  postCause,
);
reconciliationRouter.post(
  '/breaks/:id/ticket',
  ...canWrite,
  validateRequest({ params: breakIdParamsSchema, body: ticketBodySchema }),
  postTicket,
);
reconciliationRouter.post(
  '/breaks/:id/justify',
  ...canWrite,
  validateRequest({ params: breakIdParamsSchema, body: justifyBodySchema }),
  postJustify,
);
