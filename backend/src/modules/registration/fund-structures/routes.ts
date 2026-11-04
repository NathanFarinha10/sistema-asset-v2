import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import { getFund, listFunds } from './controllers/fundController';
import {
  fundDetailQuerySchema,
  fundIdParamsSchema,
  listFundsQuerySchema,
} from './schemas/fundSchemas';

/**
 * Cadastro › Fundos e classes (só leitura, por enquanto). Escrever entra com os fluxos
 * "Novo fundo" e "Nova classe".
 */
export const fundRouter = Router();

fundRouter.get('/', authenticate, validateRequest({ query: listFundsQuerySchema }), listFunds);

fundRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: fundIdParamsSchema, query: fundDetailQuerySchema }),
  getFund,
);
