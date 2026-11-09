import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import { getFundOverview, listFundOverview } from './controllers/fundOverviewController';
import { getHouse } from './controllers/houseController';
import {
  fundDetailQuerySchema,
  fundIdParamsSchema,
  fundOverviewQuerySchema,
  houseQuerySchema,
} from './schemas/fundOverviewSchemas';

/**
 * Operação › Fundos: como está cada fundo no dia, com a última carteira de cada classe (do
 * administrador ou da reconstrução), a última oficial e a cota gerencial do livro. Só leitura.
 */
export const fundOverviewRouter = Router();

fundOverviewRouter.get(
  '/',
  authenticate,
  validateRequest({ query: fundOverviewQuerySchema }),
  listFundOverview,
);
// Antes de /:id: os Big Numbers da casa (Dashboard Geral › Visão da gestora).
fundOverviewRouter.get(
  '/house',
  authenticate,
  validateRequest({ query: houseQuerySchema }),
  getHouse,
);
fundOverviewRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: fundIdParamsSchema, query: fundDetailQuerySchema }),
  getFundOverview,
);
