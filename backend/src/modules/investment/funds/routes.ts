import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import { getFundOverview, listFundOverview } from './controllers/fundOverviewController';
import {
  fundDetailQuerySchema,
  fundIdParamsSchema,
  fundOverviewQuerySchema,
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
fundOverviewRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: fundIdParamsSchema, query: fundDetailQuerySchema }),
  getFundOverview,
);
