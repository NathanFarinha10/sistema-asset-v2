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
import { getBoletaBoard } from './controllers/boletaBoardController';
import {
  createOperation,
  getOperation,
  getPreview,
  listClasses,
  listOperations,
  postAnalysis,
  postApproval,
  postCancel,
  postCheck,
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
  listMinutesQuerySchema,
  listOperationsQuerySchema,
  minutePatchBodySchema,
  newMinuteBodySchema,
  newOperationBodySchema,
  orderBodySchema,
  pretradeBodySchema,
  previewQuerySchema,
} from './schemas/tradingSchemas';
import {
  getContext,
  getScenarios,
  postArchiveScenario,
  postRun,
  postScenario,
  putScenario,
} from './controllers/simulatorController';
import {
  cancelOpinion,
  createOpinion,
  getOpinion,
  listOpinions,
  patchOpinion,
  signOpinion,
} from './controllers/opinionController';
import {
  cancelOpinionBodySchema,
  listOpinionsQuerySchema,
  newOpinionBodySchema,
  opinionPatchBodySchema,
} from './schemas/opinionSchemas';
import { boardQuerySchema } from './schemas/boletaBoardSchemas';
import {
  contextQuerySchema,
  createScenarioBodySchema,
  runBodySchema,
  scenarioIdParamsSchema,
  scenariosQuerySchema,
  updateScenarioBodySchema,
} from './schemas/simulatorSchemas';

/**
 * Operação › Trading (pacote esteira-e-comite, ADR 0012 fase 3): a esteira de operações, a
 * ata do comitê, os pareceres do gestor e o Simulador (Pré Trading). Cada etapa pede a sua capacidade; a
 * segregação de funções é conferida no serviço. Simular é leitura; salvar e arquivar cenário
 * pedem `simular_operacao`.
 */
export const tradingRouter = Router();

tradingRouter.get(
  '/simulator/context',
  authenticate,
  validateRequest({ query: contextQuerySchema }),
  getContext,
);
tradingRouter.post(
  '/simulator/run',
  authenticate,
  validateRequest({ body: runBodySchema }),
  postRun,
);
tradingRouter.get(
  '/simulator/scenarios',
  authenticate,
  validateRequest({ query: scenariosQuerySchema }),
  getScenarios,
);
tradingRouter.post(
  '/simulator/scenarios',
  authenticate,
  requireCapability('simular_operacao'),
  validateRequest({ body: createScenarioBodySchema }),
  postScenario,
);
tradingRouter.put(
  '/simulator/scenarios/:id',
  authenticate,
  requireCapability('simular_operacao'),
  validateRequest({ params: scenarioIdParamsSchema, body: updateScenarioBodySchema }),
  putScenario,
);
tradingRouter.post(
  '/simulator/scenarios/:id/archive',
  authenticate,
  requireCapability('simular_operacao'),
  validateRequest({ params: scenarioIdParamsSchema }),
  postArchiveScenario,
);

tradingRouter.get(
  '/boletas',
  authenticate,
  validateRequest({ query: boardQuerySchema }),
  getBoletaBoard,
);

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

tradingRouter.get(
  '/manager-opinions',
  authenticate,
  validateRequest({ query: listOpinionsQuerySchema }),
  listOpinions,
);
tradingRouter.post(
  '/manager-opinions',
  authenticate,
  requireCapability('solicitar_parecer_gestor'),
  validateRequest({ body: newOpinionBodySchema }),
  createOpinion,
);
tradingRouter.get(
  '/manager-opinions/:id',
  authenticate,
  validateRequest({ params: idParamsSchema }),
  getOpinion,
);
tradingRouter.patch(
  '/manager-opinions/:id',
  authenticate,
  requireCapability('assinar_parecer_gestor'),
  validateRequest({ params: idParamsSchema, body: opinionPatchBodySchema }),
  patchOpinion,
);
tradingRouter.post(
  '/manager-opinions/:id/sign',
  authenticate,
  requireCapability('assinar_parecer_gestor'),
  validateRequest({ params: idParamsSchema }),
  signOpinion,
);
tradingRouter.post(
  '/manager-opinions/:id/cancel',
  authenticate,
  requireCapability('solicitar_parecer_gestor'),
  validateRequest({ params: idParamsSchema, body: cancelOpinionBodySchema }),
  cancelOpinion,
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
