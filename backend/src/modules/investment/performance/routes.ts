import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getBenchmarks,
  getClass,
  getRanking,
  postBenchmark,
  postEndBenchmark,
} from './controllers/performanceController';
import {
  asOfQuerySchema,
  benchmarkBodySchema,
  benchmarkIdParamsSchema,
  classIdParamsSchema,
  endBenchmarkBodySchema,
} from './schemas/performanceSchemas';

/**
 * Gestão › Controle › Performance (pacote performance). Todos leem; cadastrar e encerrar o
 * benchmark de uma subclasse pede `editar_cadastro`.
 */
export const performanceRouter = Router();

const canEdit = [authenticate, requireCapability('editar_cadastro')] as const;

performanceRouter.get(
  '/ranking',
  authenticate,
  validateRequest({ query: asOfQuerySchema }),
  getRanking,
);
performanceRouter.get(
  '/classes/:id',
  authenticate,
  validateRequest({ params: classIdParamsSchema, query: asOfQuerySchema }),
  getClass,
);
performanceRouter.get('/benchmarks', authenticate, getBenchmarks);
performanceRouter.post(
  '/benchmarks',
  ...canEdit,
  validateRequest({ body: benchmarkBodySchema }),
  postBenchmark,
);
performanceRouter.post(
  '/benchmarks/:id/end',
  ...canEdit,
  validateRequest({ params: benchmarkIdParamsSchema, body: endBenchmarkBodySchema }),
  postEndBenchmark,
);
