import { Router } from 'express';

import {
  attachManagerScope,
  authenticate,
  requireCapability,
  uploadSingleFile,
  validateRequest,
} from '../../../api/middlewares';

import {
  getDocumentFile,
  getDocuments,
  getHistory,
  getOptions,
  getOverview,
  getSeries,
  getTemplates,
  postCloseOccurrence,
  postDocument,
  postSeries,
  postStopSeries,
  postSync,
  postWithdrawDocument,
} from './controllers/agendaController';
import {
  closeOccurrenceSchema,
  createDocumentSchema,
  createSeriesSchema,
  fundQuerySchema,
  idParamsSchema,
  optionalFundQuerySchema,
  optionalSubjectQuerySchema,
  overviewQuerySchema,
  reasonSchema,
  subjectQuerySchema,
} from './schemas/agendaSchemas';
import { ALLOWED_FILE_EXTENSIONS, MAX_FILE_BYTES } from './utils/governance';

/**
 * Atividades › Agenda (pacote atividades): as obrigações do fundo, as ocorrências que a regra
 * cria, a evidência de cumprimento e os documentos. A sincronização é automática (`scheduler.ts`:
 * ao subir o servidor e de hora em hora); a rota `/sync` e `npm run agenda:sync` ficam para uso
 * manual do administrador.
 */
export const agendaRouter = Router();

const upload = uploadSingleFile('arquivo', {
  maxBytes: MAX_FILE_BYTES,
  extensions: ALLOWED_FILE_EXTENSIONS,
  optional: true,
});

agendaRouter.get('/options', authenticate, attachManagerScope, getOptions);
agendaRouter.get(
  '/overview',
  authenticate,
  attachManagerScope,
  validateRequest({ query: overviewQuerySchema }),
  getOverview,
);
agendaRouter.get(
  '/history',
  authenticate,
  attachManagerScope,
  validateRequest({ query: subjectQuerySchema }),
  getHistory,
);
agendaRouter.get(
  '/series',
  authenticate,
  attachManagerScope,
  validateRequest({ query: optionalSubjectQuerySchema }),
  getSeries,
);
agendaRouter.post(
  '/series',
  authenticate,
  attachManagerScope,
  requireCapability('gerir_agenda'),
  validateRequest({ body: createSeriesSchema }),
  postSeries,
);
agendaRouter.post(
  '/series/:id/stop',
  authenticate,
  attachManagerScope,
  requireCapability('gerir_agenda'),
  validateRequest({ params: idParamsSchema, body: reasonSchema }),
  postStopSeries,
);
agendaRouter.post(
  '/occurrences/:id/close',
  authenticate,
  attachManagerScope,
  requireCapability('gerir_agenda'),
  validateRequest({ params: idParamsSchema, body: closeOccurrenceSchema }),
  postCloseOccurrence,
);
agendaRouter.get(
  '/templates',
  authenticate,
  attachManagerScope,
  validateRequest({ query: fundQuerySchema }),
  getTemplates,
);
agendaRouter.post('/sync', authenticate, requireCapability('gerir_agenda'), postSync);
agendaRouter.get(
  '/documents',
  authenticate,
  attachManagerScope,
  validateRequest({ query: optionalFundQuerySchema }),
  getDocuments,
);
agendaRouter.post(
  '/documents',
  authenticate,
  attachManagerScope,
  requireCapability('gerir_agenda'),
  upload,
  validateRequest({ body: createDocumentSchema }),
  postDocument,
);
agendaRouter.get(
  '/documents/:id/file',
  authenticate,
  attachManagerScope,
  validateRequest({ params: idParamsSchema }),
  getDocumentFile,
);
agendaRouter.post(
  '/documents/:id/withdraw',
  authenticate,
  attachManagerScope,
  requireCapability('gerir_agenda'),
  validateRequest({ params: idParamsSchema, body: reasonSchema }),
  postWithdrawDocument,
);
