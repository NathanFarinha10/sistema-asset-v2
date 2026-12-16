import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getClassDifferences,
  getCostAnchors,
  getClassFees,
  getComparison,
  getDayPortfolio,
  getFundAnalysis,
  getFundEvolution,
  getFundOverview,
  getFundReport,
  getProvisions,
  listFundOverview,
  postAnnulCostAnchor,
  postCostAnchor,
  putProvisionAlias,
} from './controllers/fundOverviewController';
import { getHouse, getHouseEvolution } from './controllers/houseController';
import {
  annulCostAnchorBodySchema,
  classDifferencesQuerySchema,
  classFeesParamsSchema,
  classFeesQuerySchema,
  comparisonParamsSchema,
  costAnchorParamsSchema,
  createCostAnchorBodySchema,
  fundAnalysisQuerySchema,
  fundDetailQuerySchema,
  fundIdParamsSchema,
  fundOverviewQuerySchema,
  fundPositionParamsSchema,
  fundReportQuerySchema,
  houseQuerySchema,
  provisionAliasBodySchema,
  provisionAliasParamsSchema,
  provisionsParamsSchema,
} from './schemas/fundOverviewSchemas';

/**
 * Gestão › Fundos: como está cada fundo no dia, com a última carteira de cada subclasse (do
 * administrador ou da reconstrução) e a última oficial. Leitura, com duas escritas: a
 * identificação que o analista dá ao código de provisão do fundo e o preço médio que ele informa
 * para uma posição (lançar e anular).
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
fundOverviewRouter.get(
  '/:id/positions/:carteiraId/cost-anchors',
  authenticate,
  validateRequest({ params: fundPositionParamsSchema, query: fundOverviewQuerySchema }),
  getCostAnchors,
);
fundOverviewRouter.post(
  '/:id/cost-anchors',
  authenticate,
  requireCapability('informar_preco_medio'),
  validateRequest({ params: fundIdParamsSchema, body: createCostAnchorBodySchema }),
  postCostAnchor,
);
fundOverviewRouter.post(
  '/:id/cost-anchors/:anchorId/annul',
  authenticate,
  requireCapability('informar_preco_medio'),
  validateRequest({ params: costAnchorParamsSchema, body: annulCostAnchorBodySchema }),
  postAnnulCostAnchor,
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
  '/:id/reports/management',
  authenticate,
  validateRequest({ params: fundIdParamsSchema, query: fundReportQuerySchema }),
  getFundReport,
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
