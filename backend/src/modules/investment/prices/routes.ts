import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import { getInstrument, getOverview, postAnnul, postManual } from './controllers/priceController';
import {
  annulBodySchema,
  instrumentParamsSchema,
  manualBodySchema,
  manualParamsSchema,
  overviewQuerySchema,
} from './schemas/priceSchemas';

export { manualPriceAnnulmentExecutor, manualPriceExecutor } from './services/priceService';

/**
 * Operação › Backoffice › Preços (pacote livro-e-cota-gerencial, seção "Preços"). Todos leem;
 * informar e anular preço manual pedem `informar_preco` e abrem um pedido de aprovação (202):
 * quem pede não aprova.
 */
export const priceRouter = Router();

const canWrite = [authenticate, requireCapability('informar_preco')] as const;

priceRouter.get('/', authenticate, validateRequest({ query: overviewQuerySchema }), getOverview);
priceRouter.get(
  '/instruments/:id',
  authenticate,
  validateRequest({ params: instrumentParamsSchema, query: overviewQuerySchema }),
  getInstrument,
);
priceRouter.post('/manual', ...canWrite, validateRequest({ body: manualBodySchema }), postManual);
priceRouter.post(
  '/manual/:id/annul',
  ...canWrite,
  validateRequest({ params: manualParamsSchema, body: annulBodySchema }),
  postAnnul,
);
