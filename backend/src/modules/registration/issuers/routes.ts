import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import { getIssuer, listIssuers } from './controllers/issuerController';
import {
  issuerDetailQuerySchema,
  issuerIdParamsSchema,
  listIssuersQuerySchema,
} from './schemas/issuerSchemas';

/**
 * Cadastro › Emissores e grupos (só leitura, por enquanto). Grupo econômico ainda não
 * existe: não há esse dado no sistema anterior (pacote cadastro-mestre).
 */
export const issuerRouter = Router();

issuerRouter.get(
  '/',
  authenticate,
  validateRequest({ query: listIssuersQuerySchema }),
  listIssuers,
);

issuerRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: issuerIdParamsSchema, query: issuerDetailQuerySchema }),
  getIssuer,
);
