import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import { getAsset, listAssetClassExposure, listAssets } from './controllers/assetController';
import {
  assetDetailQuerySchema,
  assetExposureQuerySchema,
  assetIdParamsSchema,
  assetListQuerySchema,
} from './schemas/assetSchemas';

/**
 * Operação › Ativos: o que os fundos têm, por ativo, e quem detém cada um, a partir da última
 * carteira de cada classe até o dia. Só leitura.
 */
export const assetRouter = Router();

assetRouter.get('/', authenticate, validateRequest({ query: assetListQuerySchema }), listAssets);
assetRouter.get(
  '/asset-classes',
  authenticate,
  validateRequest({ query: assetExposureQuerySchema }),
  listAssetClassExposure,
);
assetRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: assetIdParamsSchema, query: assetDetailQuerySchema }),
  getAsset,
);
