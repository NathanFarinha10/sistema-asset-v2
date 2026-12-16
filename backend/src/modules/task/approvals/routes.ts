import { Router } from 'express';

import { attachManagerScope, authenticate, validateRequest } from '../../../api/middlewares';

import { listApprovals, postDecision } from './controllers/approvalController';
import { decisionSchema, idParamsSchema, listQuerySchema } from './schemas/approvalSchemas';

/**
 * Atividades › Aprovações (pacote atividades): o segundo olho. A permissão de decidir depende
 * do tipo do pedido (a capacidade do executor) e de não ser quem pediu, por isso é conferida no
 * serviço, não por `requireCapability`.
 */
export const approvalRouter = Router();

approvalRouter.get(
  '/',
  authenticate,
  attachManagerScope,
  validateRequest({ query: listQuerySchema }),
  listApprovals,
);
approvalRouter.post(
  '/:id/decision',
  authenticate,
  attachManagerScope,
  validateRequest({ params: idParamsSchema, body: decisionSchema }),
  postDecision,
);
