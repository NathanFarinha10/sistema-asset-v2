import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getClass,
  getOverview,
  postAnnul,
  postPreview,
  postRequest,
  putEdit,
} from './controllers/quotaEventController';
import {
  annulBodySchema,
  classIdParamsSchema,
  editBodySchema,
  eventIdParamsSchema,
  previewBodySchema,
  requestBodySchema,
} from './schemas/quotaEventSchemas';
import {
  getAssetEvent,
  getAssetOverview,
  postAssetAnnul,
  postAssetPreview,
  postAssetRequest,
} from './controllers/assetEventController';
import {
  assetDraftSchema,
  assetEventIdParamsSchema,
  assetRequestBodySchema,
} from './schemas/assetEventSchemas';

export {
  quotaEventAnnulmentExecutor,
  quotaEventEditExecutor,
  quotaEventExecutor,
} from './services/quotaEventService';
export { assetEventAnnulmentExecutor, assetEventExecutor } from './services/assetEventService';

/**
 * Operação › Backoffice › Eventos. Fase A: eventos de cota (pacote carteiras-reconstrucao,
 * regras 16 e 17). Fase B: eventos de ativos, registrados na aprovação. Todos leem;
 * lançar e anular pedem `lancar_evento` e abrem um pedido de aprovação (202): quem pede não
 * aprova.
 */
export const eventRouter = Router();

const canWrite = [authenticate, requireCapability('lancar_evento')] as const;

eventRouter.get('/quota/overview', authenticate, getOverview);
eventRouter.get(
  '/quota/classes/:id',
  authenticate,
  validateRequest({ params: classIdParamsSchema }),
  getClass,
);
eventRouter.post(
  '/quota/preview',
  ...canWrite,
  validateRequest({ body: previewBodySchema }),
  postPreview,
);
eventRouter.post('/quota', ...canWrite, validateRequest({ body: requestBodySchema }), postRequest);
eventRouter.put(
  '/quota/:id',
  ...canWrite,
  validateRequest({ params: eventIdParamsSchema, body: editBodySchema }),
  putEdit,
);
eventRouter.post(
  '/quota/:id/annul',
  ...canWrite,
  validateRequest({ params: eventIdParamsSchema, body: annulBodySchema }),
  postAnnul,
);

eventRouter.get('/assets/overview', authenticate, getAssetOverview);
eventRouter.get(
  '/assets/:id',
  authenticate,
  validateRequest({ params: assetEventIdParamsSchema }),
  getAssetEvent,
);
eventRouter.post(
  '/assets/preview',
  ...canWrite,
  validateRequest({ body: assetDraftSchema }),
  postAssetPreview,
);
eventRouter.post(
  '/assets',
  ...canWrite,
  validateRequest({ body: assetRequestBodySchema }),
  postAssetRequest,
);
eventRouter.post(
  '/assets/:id/annul',
  ...canWrite,
  validateRequest({ params: assetEventIdParamsSchema, body: annulBodySchema }),
  postAssetAnnul,
);
