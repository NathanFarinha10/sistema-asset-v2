import { Router } from 'express';

import {
  getDailyClasses,
  getDailyReview,
  postDailyHistorical,
  postDailyPreview,
  postDailyPublish,
  postDailyRead,
  postDailyReturn,
  postDailyVoid,
  postDailyXml,
} from './controllers/dailyPortfolioController';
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
  reprocess,
} from './controllers/ingestionController';
import { registerIngestionListeners } from './listeners';
import {
  dailyClassQuerySchema,
  dailyContextSchema,
  dailyReasonSchema,
  dailyReviewParams,
  dailySubmissionSchema,
  dailyXmlQuerySchema,
} from './schemas/dailyPortfolioSchemas';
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
const canReview = requireCapability('reconciliar');

export { dailyPublicationExecutor, dailyVoidExecutor } from './services/dailyPortfolioService';

ingestionRouter.get('/daily/classes', authenticate, getDailyClasses);
ingestionRouter.get(
  '/daily/review',
  authenticate,
  validateRequest({ query: dailyContextSchema }),
  getDailyReview,
);
ingestionRouter.post(
  '/daily/xml/read',
  authenticate,
  canSend,
  validateRequest({ query: dailyClassQuerySchema }),
  upload,
  postDailyRead,
);
ingestionRouter.post(
  '/daily/xml',
  authenticate,
  canSend,
  validateRequest({ query: dailyXmlQuerySchema }),
  upload,
  postDailyXml,
);
ingestionRouter.post(
  '/daily/historical',
  authenticate,
  canSend,
  canReview,
  validateRequest({ query: dailyClassQuerySchema }),
  upload,
  postDailyHistorical,
);
ingestionRouter.post(
  '/daily/reviews/:id/preview',
  authenticate,
  canReview,
  validateRequest({ params: dailyReviewParams, body: dailySubmissionSchema }),
  postDailyPreview,
);
ingestionRouter.post(
  '/daily/reviews/:id/publish',
  authenticate,
  canReview,
  validateRequest({ params: dailyReviewParams, body: dailySubmissionSchema }),
  postDailyPublish,
);
ingestionRouter.post(
  '/daily/reviews/:id/return',
  authenticate,
  canReview,
  validateRequest({ params: dailyReviewParams, body: dailyReasonSchema }),
  postDailyReturn,
);
ingestionRouter.post(
  '/daily/reviews/:id/void',
  authenticate,
  canReview,
  validateRequest({ params: dailyReviewParams, body: dailyReasonSchema }),
  postDailyVoid,
);

ingestionRouter.post('/preview', authenticate, canSend, upload, previewFile);
ingestionRouter.post(
  '/files/:id/reprocess',
  authenticate,
  canSend,
  validateRequest({ params: fileIdParamsSchema }),
  reprocess,
);
