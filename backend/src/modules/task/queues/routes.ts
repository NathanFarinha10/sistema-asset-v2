import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  actOnItem,
  createItem,
  getItem,
  getSummary,
  listDesks,
  listItems,
  listPeople,
  stopRecurrence,
  syncIngestion,
} from './controllers/queueController';
import { registerQueueListeners } from './listeners';
import {
  actionBodySchema,
  createItemBodySchema,
  itemIdParamsSchema,
  listItemsQuerySchema,
  recurrenceIdParamsSchema,
} from './schemas/queueSchemas';

registerQueueListeners();

/**
 * Atividades › Filas por área e Pendências de dados (pacote filas-de-atividades): os itens,
 * o resumo por área, o item com os eventos, as ações e a atividade de pessoa.
 */
export const queueRouter = Router();

queueRouter.get(
  '/items',
  authenticate,
  validateRequest({ query: listItemsQuerySchema }),
  listItems,
);
queueRouter.get('/summary', authenticate, getSummary);
queueRouter.get(
  '/items/:id',
  authenticate,
  validateRequest({ params: itemIdParamsSchema }),
  getItem,
);
queueRouter.post(
  '/items',
  authenticate,
  validateRequest({ body: createItemBodySchema }),
  createItem,
);
queueRouter.post(
  '/items/:id/actions',
  authenticate,
  validateRequest({ params: itemIdParamsSchema, body: actionBodySchema }),
  actOnItem,
);
queueRouter.get('/people', authenticate, listPeople);
queueRouter.get('/desks', authenticate, listDesks);
queueRouter.post(
  '/recurrences/:id/stop',
  authenticate,
  validateRequest({ params: recurrenceIdParamsSchema }),
  stopRecurrence,
);
queueRouter.post(
  '/sync/ingestion',
  authenticate,
  requireCapability('sincronizar_pendencias'),
  syncIngestion,
);
