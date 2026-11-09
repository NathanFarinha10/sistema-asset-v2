import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  closeMinute,
  correctMinute,
  createMinute,
  getMinute,
  listMinutes,
  listVoters,
  patchMinute,
} from './controllers/committeeController';
import {
  createOperation,
  getOperation,
  getPreview,
  listClasses,
  listLimits,
  listOperations,
  postAnalysis,
  postApproval,
  postCancel,
  postCheck,
  postLimit,
  postOrder,
  postPretrade,
} from './controllers/tradingController';
import {
  analysisBodySchema,
  approvalBodySchema,
  cancelBodySchema,
  checkBodySchema,
  closeMinuteBodySchema,
  idParamsSchema,
  limitBodySchema,
  listMinutesQuerySchema,
  listOperationsQuerySchema,
  minutePatchBodySchema,
  newMinuteBodySchema,
  newOperationBodySchema,
  orderBodySchema,
  pretradeBodySchema,
  previewQuerySchema,
} from './schemas/tradingSchemas';

/**
 * Operação › Trading (pacote esteira-e-comite, ADR 0012 fase 3): a esteira de operações, a
 * alçada de cada fundo e a ata do comitê. Cada etapa pede a sua capacidade; a segregação de
 * funções é conferida no serviço.
 */
export const tradingRouter = Router();

tradingRouter.get('/classes', authenticate, listClasses);
tradingRouter.get(
  '/preview',
  authenticate,
  validateRequest({ query: previewQuerySchema }),
  getPreview,
);

tradingRouter.get(
  '/operations',
  authenticate,
  validateRequest({ query: listOperationsQuerySchema }),
  listOperations,
);
tradingRouter.post(
  '/operations',
  authenticate,
  requireCapability('esteira_solicitar'),
  validateRequest({ body: newOperationBodySchema }),
  createOperation,
);
tradingRouter.get(
  '/operations/:id',
  authenticate,
  validateRequest({ params: idParamsSchema }),
  getOperation,
);
tradingRouter.post(
  '/operations/:id/analysis',
  authenticate,
  requireCapability('esteira_analisar'),
  validateRequest({ params: idParamsSchema, body: analysisBodySchema }),
  postAnalysis,
);
tradingRouter.post(
  '/operations/:id/pretrade',
  authenticate,
  requireCapability('esteira_pretrade'),
  validateRequest({ params: idParamsSchema, body: pretradeBodySchema }),
  postPretrade,
);
tradingRouter.post(
  '/operations/:id/approval',
  authenticate,
  requireCapability('esteira_aprovar'),
  validateRequest({ params: idParamsSchema, body: approvalBodySchema }),
  postApproval,
);
tradingRouter.post(
  '/operations/:id/order',
  authenticate,
  requireCapability('esteira_ordem'),
  validateRequest({ params: idParamsSchema, body: orderBodySchema }),
  postOrder,
);
tradingRouter.post(
  '/operations/:id/check',
  authenticate,
  requireCapability('esteira_conferir'),
  validateRequest({ params: idParamsSchema, body: checkBodySchema }),
  postCheck,
);
tradingRouter.post(
  '/operations/:id/cancel',
  authenticate,
  requireCapability('esteira_solicitar'),
  validateRequest({ params: idParamsSchema, body: cancelBodySchema }),
  postCancel,
);

tradingRouter.get('/approval-limits', authenticate, listLimits);
tradingRouter.post(
  '/approval-limits',
  authenticate,
  requireCapability('definir_alcada'),
  validateRequest({ body: limitBodySchema }),
  postLimit,
);

tradingRouter.get(
  '/committee/minutes',
  authenticate,
  validateRequest({ query: listMinutesQuerySchema }),
  listMinutes,
);
tradingRouter.get('/committee/voters', authenticate, listVoters);
tradingRouter.post(
  '/committee/minutes',
  authenticate,
  requireCapability('gerir_comite'),
  validateRequest({ body: newMinuteBodySchema }),
  createMinute,
);
tradingRouter.get(
  '/committee/minutes/:id',
  authenticate,
  validateRequest({ params: idParamsSchema }),
  getMinute,
);
tradingRouter.patch(
  '/committee/minutes/:id',
  authenticate,
  requireCapability('gerir_comite'),
  validateRequest({ params: idParamsSchema, body: minutePatchBodySchema }),
  patchMinute,
);
tradingRouter.post(
  '/committee/minutes/:id/close',
  authenticate,
  requireCapability('gerir_comite'),
  validateRequest({ params: idParamsSchema, body: closeMinuteBodySchema }),
  closeMinute,
);
tradingRouter.post(
  '/committee/minutes/:id/correction',
  authenticate,
  requireCapability('gerir_comite'),
  validateRequest({ params: idParamsSchema }),
  correctMinute,
);
