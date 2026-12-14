import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getMovements,
  postAnnulMovement,
  postBoleta,
  postCancelBoleta,
} from './controllers/movementController';
import {
  createBoletaBodySchema,
  idParamsSchema,
  listMovementsQuerySchema,
  reasonBodySchema,
} from './schemas/movementSchemas';

/**
 * Operação › Movimentações (adendo de 14/12/2026 ao ADR 0003): as boletas que o backoffice
 * registra e as movimentações que o analista confirma ao subir a carteira. O quadro de boletas
 * (leitura) mora em Trading; aqui ficam o registro e o cancelamento, e o histórico de
 * movimentações do fundo.
 */
export const movementsRouter = Router();

movementsRouter.post(
  '/boletas',
  authenticate,
  requireCapability('lancar_boleta'),
  validateRequest({ body: createBoletaBodySchema }),
  postBoleta,
);
movementsRouter.post(
  '/boletas/:id/cancel',
  authenticate,
  requireCapability('lancar_boleta'),
  validateRequest({ params: idParamsSchema, body: reasonBodySchema }),
  postCancelBoleta,
);

movementsRouter.get(
  '/',
  authenticate,
  validateRequest({ query: listMovementsQuerySchema }),
  getMovements,
);
movementsRouter.post(
  '/:id/annul',
  authenticate,
  requireCapability('reconciliar'),
  validateRequest({ params: idParamsSchema, body: reasonBodySchema }),
  postAnnulMovement,
);
