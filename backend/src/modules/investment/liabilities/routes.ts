import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getClass,
  getOverview,
  postAnnul,
  postMovement,
} from './controllers/liabilitiesController';
import {
  annulBodySchema,
  dateQuerySchema,
  idParamsSchema,
  movementBodySchema,
} from './schemas/liabilitiesSchemas';

/**
 * Operação › Backoffice › Passivo (pacote cotistas). Todos leem os totais e a concentração;
 * nomes, documentos e movimentações pedem `ver_passivo` (sem ela, a resposta vem sem nomes);
 * lançar e anular movimentação pedem `gerir_passivo`.
 */
export const liabilitiesRouter = Router();

const canWrite = [authenticate, requireCapability('gerir_passivo')] as const;

liabilitiesRouter.get(
  '/overview',
  authenticate,
  validateRequest({ query: dateQuerySchema }),
  getOverview,
);
liabilitiesRouter.get(
  '/classes/:id',
  authenticate,
  validateRequest({ params: idParamsSchema, query: dateQuerySchema }),
  getClass,
);
liabilitiesRouter.post(
  '/movements',
  ...canWrite,
  validateRequest({ body: movementBodySchema }),
  postMovement,
);
liabilitiesRouter.post(
  '/movements/:id/annul',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: annulBodySchema }),
  postAnnul,
);
