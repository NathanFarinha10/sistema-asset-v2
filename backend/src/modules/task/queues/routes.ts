import { Router } from 'express';

import {
  attachManagerScope,
  authenticate,
  requireCapability,
  uploadSingleFile,
  validateRequest,
} from '../../../api/middlewares';

import {
  actOnItem,
  cancelReminder,
  createItem,
  getDocumentFile,
  getItem,
  getSummary,
  listItems,
  listPeople,
  postDocument,
  postReminder,
  stopRecurrence,
  syncIngestion,
  withdrawDocument,
} from './controllers/queueController';
import { registerQueueListeners } from './listeners';
import {
  actionBodySchema,
  createItemBodySchema,
  createReminderBodySchema,
  documentIdParamsSchema,
  itemIdParamsSchema,
  listItemsQuerySchema,
  recurrenceIdParamsSchema,
  reminderIdParamsSchema,
  summaryQuerySchema,
  withdrawDocumentBodySchema,
} from './schemas/queueSchemas';
import { QUEUE_DOCUMENT_EXTENSIONS, QUEUE_DOCUMENT_MAX_BYTES } from './types/queue.types';

registerQueueListeners();

/**
 * Atividades › Minhas tarefas e Filas por área (pacote filas-de-atividades): os itens, o resumo
 * por área, o item com os eventos, as ações, a atividade de pessoa e os documentos da tarefa.
 */
export const queueRouter = Router();

queueRouter.get(
  '/items',
  authenticate,
  attachManagerScope,
  validateRequest({ query: listItemsQuerySchema }),
  listItems,
);
queueRouter.get(
  '/summary',
  authenticate,
  attachManagerScope,
  validateRequest({ query: summaryQuerySchema }),
  getSummary,
);
queueRouter.get(
  '/items/:id',
  authenticate,
  attachManagerScope,
  validateRequest({ params: itemIdParamsSchema }),
  getItem,
);
queueRouter.post(
  '/items',
  authenticate,
  attachManagerScope,
  validateRequest({ body: createItemBodySchema }),
  createItem,
);
queueRouter.post(
  '/items/:id/actions',
  authenticate,
  attachManagerScope,
  validateRequest({ params: itemIdParamsSchema, body: actionBodySchema }),
  actOnItem,
);
/**
 * Documentos da tarefa (27/11/2026): anexar (multipart, campo `arquivo`), baixar e retirar com
 * motivo. Quem pode está na regra `canManageDocuments`; baixar é de quem lê a fila.
 */
queueRouter.post(
  '/items/:id/documents',
  authenticate,
  attachManagerScope,
  uploadSingleFile('arquivo', {
    maxBytes: QUEUE_DOCUMENT_MAX_BYTES,
    extensions: QUEUE_DOCUMENT_EXTENSIONS,
  }),
  validateRequest({ params: itemIdParamsSchema }),
  postDocument,
);
queueRouter.get(
  '/documents/:docId/file',
  authenticate,
  attachManagerScope,
  validateRequest({ params: documentIdParamsSchema }),
  getDocumentFile,
);
queueRouter.post(
  '/documents/:docId/withdraw',
  authenticate,
  attachManagerScope,
  validateRequest({ params: documentIdParamsSchema, body: withdrawDocumentBodySchema }),
  withdrawDocument,
);
/** Lembretes da tarefa (16/12/2026): a regra de quando avisar o responsável no sino. */
queueRouter.post(
  '/items/:id/reminders',
  authenticate,
  attachManagerScope,
  validateRequest({ params: itemIdParamsSchema, body: createReminderBodySchema }),
  postReminder,
);
queueRouter.post(
  '/reminders/:reminderId/cancel',
  authenticate,
  attachManagerScope,
  validateRequest({ params: reminderIdParamsSchema }),
  cancelReminder,
);
queueRouter.get('/people', authenticate, listPeople);
queueRouter.post(
  '/recurrences/:id/stop',
  authenticate,
  attachManagerScope,
  validateRequest({ params: recurrenceIdParamsSchema }),
  stopRecurrence,
);
queueRouter.post(
  '/sync/ingestion',
  authenticate,
  requireCapability('sincronizar_pendencias'),
  syncIngestion,
);
