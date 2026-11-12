import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getClass,
  getOverview,
  postAnnul,
  postPreview,
  postRequest,
} from './controllers/quotaEventController';
import {
  annulBodySchema,
  classIdParamsSchema,
  eventIdParamsSchema,
  previewBodySchema,
  requestBodySchema,
} from './schemas/quotaEventSchemas';

export { quotaEventAnnulmentExecutor, quotaEventExecutor } from './services/quotaEventService';

/**
 * Operação › Backoffice › Eventos, fase A: eventos de cota (pacote carteiras-reconstrucao,
 * regras 16 e 17). Todos leem; lançar e anular pedem `lancar_evento` e abrem um pedido de
 * aprovação (202): quem pede não aprova.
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
eventRouter.post(
  '/quota/:id/annul',
  ...canWrite,
  validateRequest({ params: eventIdParamsSchema, body: annulBodySchema }),
  postAnnul,
);
