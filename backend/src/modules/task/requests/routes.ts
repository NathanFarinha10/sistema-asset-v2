import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getOptions,
  listRequests,
  postClose,
  postConvert,
  postRequest,
  postTriage,
} from './controllers/requestController';
import {
  closeSchema,
  convertSchema,
  createRequestSchema,
  idParamsSchema,
  listQuerySchema,
  triageSchema,
} from './schemas/requestSchemas';

/**
 * Atividades › Solicitações (pacote atividades): o pedido de outra área ou de fora, a triagem,
 * a tarefa que ele gera e a resposta. Qualquer pessoa registra; triar, converter e encerrar
 * pedem `gerir_solicitacoes`.
 */
export const requestRouter = Router();

requestRouter.get('/options', authenticate, getOptions);
requestRouter.get('/', authenticate, validateRequest({ query: listQuerySchema }), listRequests);
requestRouter.post('/', authenticate, validateRequest({ body: createRequestSchema }), postRequest);
requestRouter.post(
  '/:id/triage',
  authenticate,
  requireCapability('gerir_solicitacoes'),
  validateRequest({ params: idParamsSchema, body: triageSchema }),
  postTriage,
);
requestRouter.post(
  '/:id/convert',
  authenticate,
  requireCapability('gerir_solicitacoes'),
  validateRequest({ params: idParamsSchema, body: convertSchema }),
  postConvert,
);
requestRouter.post(
  '/:id/close',
  authenticate,
  requireCapability('gerir_solicitacoes'),
  validateRequest({ params: idParamsSchema, body: closeSchema }),
  postClose,
);
