import { Router } from 'express';

import {
  authenticate,
  requireCapability,
  uploadSingleFile,
  validateRequest,
} from '../../../api/middlewares';

import {
  getFile,
  getPosition,
  listFiles,
  previewFile,
  receiveFile,
  reprocess,
} from './controllers/ingestionController';
import { registerIngestionListeners } from './listeners';
import {
  fileIdParamsSchema,
  listFilesQuerySchema,
  positionIdParamsSchema,
} from './schemas/ingestionSchemas';

/** O XML ANBIMA de um administrador cabe com folga; mais que isso não é carteira. */
const upload = uploadSingleFile('arquivo', { maxBytes: 25 * 1024 * 1024, extensions: ['.xml'] });

/**
 * Operação › Backoffice › Ingestão (ADR 0007; pacote ingestao-xml-anbima): arquivos
 * recebidos, execuções do leitor e carteiras do administrador (ABOR); prévia, envio e
 * reprocessamento.
 */
export const ingestionRouter = Router();

registerIngestionListeners();

ingestionRouter.get(
  '/files',
  authenticate,
  validateRequest({ query: listFilesQuerySchema }),
  listFiles,
);
ingestionRouter.get(
  '/files/:id',
  authenticate,
  validateRequest({ params: fileIdParamsSchema }),
  getFile,
);
ingestionRouter.get(
  '/positions/:id',
  authenticate,
  validateRequest({ params: positionIdParamsSchema }),
  getPosition,
);

const canSend = requireCapability('enviar_arquivo');

ingestionRouter.post('/preview', authenticate, canSend, upload, previewFile);
ingestionRouter.post('/files', authenticate, canSend, upload, receiveFile);
ingestionRouter.post(
  '/files/:id/reprocess',
  authenticate,
  canSend,
  validateRequest({ params: fileIdParamsSchema }),
  reprocess,
);
