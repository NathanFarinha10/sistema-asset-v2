import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  deleteFlowAdjustment,
  putFlowAdjustment,
  endBook,
  getBook,
  getDashboard,
  getOrganogram,
  getProject,
  listBooks,
  listProjectsForBooks,
  patchBook,
  postBook,
} from './controllers/equityController';
import {
  adjustFlowBodySchema,
  releaseFlowParamsSchema,
  bookParamsSchema,
  contextQuerySchema,
  createBookBodySchema,
  projectParamsSchema,
  projectQuerySchema,
  updateBookBodySchema,
} from './schemas/equitySchemas';

/**
 * Operação › Monitoramento › Real Estate Equity. Ler é livre; criar, editar e encerrar book pede
 * `gerir_books_equity`. Os números de capital são modelados pela planilha (não caixa), e o NAV é a
 * 100% do projeto (não a fatia do fundo).
 */
export const realEstateEquityRouter = Router();

const canManage = [authenticate, requireCapability('gerir_books_equity')] as const;

realEstateEquityRouter.get(
  '/dashboard',
  authenticate,
  validateRequest({ query: contextQuerySchema }),
  getDashboard,
);
realEstateEquityRouter.get(
  '/organogram',
  authenticate,
  validateRequest({ query: contextQuerySchema }),
  getOrganogram,
);
realEstateEquityRouter.get('/projects', authenticate, listProjectsForBooks);
realEstateEquityRouter.get(
  '/projects/:id',
  authenticate,
  validateRequest({ params: projectParamsSchema, query: projectQuerySchema }),
  getProject,
);

realEstateEquityRouter.put(
  '/projects/:id/flow-adjustments',
  authenticate,
  requireCapability('ajustar_fluxos_equity'),
  validateRequest({ params: projectParamsSchema, body: adjustFlowBodySchema }),
  putFlowAdjustment,
);
realEstateEquityRouter.delete(
  '/projects/:id/flow-adjustments/:mes/:rubrica',
  authenticate,
  requireCapability('ajustar_fluxos_equity'),
  validateRequest({ params: releaseFlowParamsSchema }),
  deleteFlowAdjustment,
);

realEstateEquityRouter.get(
  '/books',
  authenticate,
  validateRequest({ query: contextQuerySchema }),
  listBooks,
);
realEstateEquityRouter.post(
  '/books',
  ...canManage,
  validateRequest({ body: createBookBodySchema }),
  postBook,
);
realEstateEquityRouter.get(
  '/books/:id',
  authenticate,
  validateRequest({ params: bookParamsSchema, query: contextQuerySchema }),
  getBook,
);
realEstateEquityRouter.patch(
  '/books/:id',
  ...canManage,
  validateRequest({ params: bookParamsSchema, body: updateBookBodySchema }),
  patchBook,
);
realEstateEquityRouter.post(
  '/books/:id/end',
  ...canManage,
  validateRequest({ params: bookParamsSchema }),
  endBook,
);
