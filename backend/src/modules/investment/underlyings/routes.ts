import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import { getCredit, listCredits } from './controllers/creditController';
import { creditParamsSchema, creditQuerySchema } from './schemas/creditSchemas';

/**
 * Operação › Lastros: as CCIs (pacote gestao-de-ccis, etapa 1). Só leitura: o dado entra pela carga
 * do sistema anterior e, adiante, pela ingestão do arquivo da servicer. Rating, provisão e LTV vêm
 * do motor de crédito (etapa seguinte); aqui estão os fatos da servicer e as correções.
 */
export const underlyingsRouter = Router();

underlyingsRouter.get(
  '/',
  authenticate,
  validateRequest({ query: creditQuerySchema }),
  listCredits,
);
underlyingsRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: creditParamsSchema, query: creditQuerySchema }),
  getCredit,
);
