import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import { getOverview, postCollection } from './controllers/marketController';
import { overviewQuerySchema } from './schemas/marketSchemas';

/**
 * Índices, curvas e o Focus (pacote dashboard-geral, fase B): a leitura do Dashboard Geral ›
 * Mercado e a coleta pelo botão. A coleta também roda por `npm run market:collect`.
 */
export const marketRouter = Router();

marketRouter.get(
  '/overview',
  authenticate,
  validateRequest({ query: overviewQuerySchema }),
  getOverview,
);
marketRouter.post(
  '/collections',
  authenticate,
  requireCapability('coletar_mercado'),
  postCollection,
);
