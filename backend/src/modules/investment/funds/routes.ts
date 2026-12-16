import { Router } from 'express';

import {
  authenticate,
  guardFundScope,
  requireCapability,
  validateRequest,
} from '../../../api/middlewares';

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
 *
 * Escopo por gestora (fase 2): toda rota `/:id/...` é de um fundo e passa pela guarda; a lista e os
 * Big Numbers da casa só somam os fundos das gestoras da pessoa (o filtro mora no service).
 */
export const fundOverviewRouter = Router();

/** O `:id` destas rotas é o id de um fundo: fora da gestora da pessoa, 403 `FORA_DA_GESTORA`. */
const ofFund = guardFundScope({ params: ['id'] });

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
  ofFund,
  validateRequest({ params: fundPositionParamsSchema, query: fundOverviewQuerySchema }),
  getDayPortfolio,
);
fundOverviewRouter.get(
  '/:id/positions/:carteiraId/comparison',
  authenticate,
  ofFund,
  validateRequest({ params: comparisonParamsSchema }),
  getComparison,
);
fundOverviewRouter.get(
  '/:id/positions/:carteiraId/provisions',
  authenticate,
  ofFund,
  validateRequest({ params: provisionsParamsSchema }),
  getProvisions,
);
fundOverviewRouter.get(
  '/:id/positions/:carteiraId/cost-anchors',
  authenticate,
  ofFund,
  validateRequest({ params: fundPositionParamsSchema, query: fundOverviewQuerySchema }),
  getCostAnchors,
);
fundOverviewRouter.post(
  '/:id/cost-anchors',
  authenticate,
  requireCapability('informar_preco_medio'),
  ofFund,
  validateRequest({ params: fundIdParamsSchema, body: createCostAnchorBodySchema }),
  postCostAnchor,
);
fundOverviewRouter.post(
  '/:id/cost-anchors/:anchorId/annul',
  authenticate,
  requireCapability('informar_preco_medio'),
  ofFund,
  validateRequest({ params: costAnchorParamsSchema, body: annulCostAnchorBodySchema }),
  postAnnulCostAnchor,
);
fundOverviewRouter.put(
  '/:id/provision-aliases/:codigo',
  authenticate,
  requireCapability('editar_cadastro'),
  ofFund,
  validateRequest({ params: provisionAliasParamsSchema, body: provisionAliasBodySchema }),
  putProvisionAlias,
);
fundOverviewRouter.get(
  '/:id/classes/:classId/fees',
  authenticate,
  ofFund,
  validateRequest({ params: classFeesParamsSchema, query: classFeesQuerySchema }),
  getClassFees,
);
fundOverviewRouter.get(
  '/:id/classes/:classId/differences',
  authenticate,
  ofFund,
  validateRequest({ params: classFeesParamsSchema, query: classDifferencesQuerySchema }),
  getClassDifferences,
);
fundOverviewRouter.get(
  '/:id/analysis',
  authenticate,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, query: fundAnalysisQuerySchema }),
  getFundAnalysis,
);
fundOverviewRouter.get(
  '/:id/reports/management',
  authenticate,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, query: fundReportQuerySchema }),
  getFundReport,
);
fundOverviewRouter.get(
  '/:id/evolution',
  authenticate,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, query: fundOverviewQuerySchema }),
  getFundEvolution,
);
fundOverviewRouter.get(
  '/:id',
  authenticate,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, query: fundDetailQuerySchema }),
  getFundOverview,
);
