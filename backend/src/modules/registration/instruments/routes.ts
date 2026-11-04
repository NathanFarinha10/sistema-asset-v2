import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import {
  getInstrument,
  listInstruments,
  listUnionProposals,
} from './controllers/instrumentController';
import {
  instrumentDetailQuerySchema,
  instrumentIdParamsSchema,
  listInstrumentsQuerySchema,
  listUnionProposalsQuerySchema,
} from './schemas/instrumentSchemas';

/**
 * Cadastro › Instrumentos (só leitura, por enquanto). Todos os perfis leem o cadastro
 * (arquitetura de páginas › quem vê o quê); escrever entra com os fluxos "Novo instrumento"
 * e "Unir ou separar cadastros".
 */
export const instrumentRouter = Router();

instrumentRouter.get(
  '/',
  authenticate,
  validateRequest({ query: listInstrumentsQuerySchema }),
  listInstruments,
);

// Antes de `/:id`, para "union-proposals" não ser lido como id.
instrumentRouter.get(
  '/union-proposals',
  authenticate,
  validateRequest({ query: listUnionProposalsQuerySchema }),
  listUnionProposals,
);

instrumentRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: instrumentIdParamsSchema, query: instrumentDetailQuerySchema }),
  getInstrument,
);
