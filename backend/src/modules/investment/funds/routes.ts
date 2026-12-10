import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getClassDifferences,
  getClassFees,
  getComparison,
  getDayPortfolio,
  getFundAnalysis,
  getFundEvolution,
  getFundOverview,
  getProvisions,
  listFundOverview,
  putProvisionAlias,
} from './controllers/fundOverviewController';
import { getHouse, getHouseEvolution } from './controllers/houseController';
import {
  classDifferencesQuerySchema,
  classFeesParamsSchema,
  classFeesQuerySchema,
  comparisonParamsSchema,
  fundAnalysisQuerySchema,
  fundDetailQuerySchema,
  fundIdParamsSchema,
  fundOverviewQuerySchema,
  fundPositionParamsSchema,
  houseQuerySchema,
  provisionAliasBodySchema,
  provisionAliasParamsSchema,
  provisionsParamsSchema,
} from './schemas/fundOverviewSchemas';

/**
 * Operação › Fundos: como está cada fundo no dia, com a última carteira de cada classe (do
 * administrador ou da reconstrução), a última oficial e a cota gerencial do livro. Leitura, com uma
 * escrita: a identificação que o analista dá ao código de provisão do fundo.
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
  '/house/evolution',
  authenticate,
  validateRequest({ query: houseQuerySchema }),
  getHouseEvolution,
);
fundOverviewRouter.get(
  '/:id/positions/:carteiraId',
  authenticate,
  validateRequest({ params: fundPositionParamsSchema, query: fundOverviewQuerySchema }),
  getDayPortfolio,
);
fundOverviewRouter.get(
  '/:id/positions/:carteiraId/comparison',
  authenticate,
  validateRequest({ params: comparisonParamsSchema }),
  getComparison,
);
fundOverviewRouter.get(
  '/:id/positions/:carteiraId/provisions',
  authenticate,
  validateRequest({ params: provisionsParamsSchema }),
  getProvisions,
);
fundOverviewRouter.put(
  '/:id/provision-aliases/:codigo',
  authenticate,
  requireCapability('editar_cadastro'),
  validateRequest({ params: provisionAliasParamsSchema, body: provisionAliasBodySchema }),
  putProvisionAlias,
);
fundOverviewRouter.get(
  '/:id/classes/:classId/fees',
  authenticate,
  validateRequest({ params: classFeesParamsSchema, query: classFeesQuerySchema }),
  getClassFees,
);
fundOverviewRouter.get(
  '/:id/classes/:classId/differences',
  authenticate,
  validateRequest({ params: classFeesParamsSchema, query: classDifferencesQuerySchema }),
  getClassDifferences,
);
fundOverviewRouter.get(
  '/:id/analysis',
  authenticate,
  validateRequest({ params: fundIdParamsSchema, query: fundAnalysisQuerySchema }),
  getFundAnalysis,
);
fundOverviewRouter.get(
  '/:id/evolution',
  authenticate,
  validateRequest({ params: fundIdParamsSchema, query: fundOverviewQuerySchema }),
  getFundEvolution,
);
fundOverviewRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: fundIdParamsSchema, query: fundDetailQuerySchema }),
  getFundOverview,
);
