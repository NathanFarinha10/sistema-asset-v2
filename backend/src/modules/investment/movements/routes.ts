import { Router } from 'express';

import {
  authenticate,
  guardFundScope,
  requireCapability,
  validateRequest,
} from '../../../api/middlewares';

import {
  getBoletaRevisions,
  getMovements,
  patchBoleta,
  postAnnulMovement,
  postBoleta,
  postCancelBoleta,
} from './controllers/movementController';
import {
  createBoletaBodySchema,
  editBoletaBodySchema,
  idParamsSchema,
  listMovementsQuerySchema,
  reasonBodySchema,
} from './schemas/movementSchemas';

/**
 * Gestão › Movimentações (adendo de 14/12/2026 ao ADR 0003): as boletas que o backoffice
 * registra e as movimentações que o analista confirma ao subir a carteira. O quadro de boletas
 * (leitura) mora em Trading; aqui ficam o registro, a correção (com o histórico das revisões) e o
 * cancelamento, e o histórico de movimentações do fundo.
 */
export const movementsRouter = Router();

movementsRouter.post(
  '/boletas',
  authenticate,
  requireCapability('lancar_boleta'),
  validateRequest({ body: createBoletaBodySchema }),
  postBoleta,
);
movementsRouter.patch(
  '/boletas/:id',
  authenticate,
  requireCapability('lancar_boleta'),
  validateRequest({ params: idParamsSchema, body: editBoletaBodySchema }),
  patchBoleta,
);
movementsRouter.get(
  '/boletas/:id/revisions',
  authenticate,
  validateRequest({ params: idParamsSchema }),
  getBoletaRevisions,
);
movementsRouter.post(
  '/boletas/:id/cancel',
  authenticate,
  requireCapability('lancar_boleta'),
  validateRequest({ params: idParamsSchema, body: reasonBodySchema }),
  postCancelBoleta,
);

// Escopo por gestora: com `fundo_id`, o fundo de fora é recusado (403); sem ele, a lista traz só os
// fundos da pessoa. As rotas de boleta e de movimentação por id resolvem o fundo do recurso no service.
movementsRouter.get(
  '/',
  authenticate,
  guardFundScope({ query: ['fundo_id'] }),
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
