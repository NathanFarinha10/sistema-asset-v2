import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import { getAsset, listAssets, listDeskExposure } from './controllers/assetController';
import {
  assetDetailQuerySchema,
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
  '/desks',
  authenticate,
  validateRequest({ query: assetDetailQuerySchema }),
  listDeskExposure,
);
assetRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: assetIdParamsSchema, query: assetDetailQuerySchema }),
  getAsset,
);
