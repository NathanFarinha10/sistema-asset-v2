import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  archiveSimulation,
  createSimulation,
  getDefaults,
  getSimulation,
  listSimulations,
  runSimulation,
  saveVersion,
  unarchiveSimulation,
} from './controllers/productController';
import {
  createSimulationBodySchema,
  defaultsQuerySchema,
  listSimulationsQuerySchema,
  runBodySchema,
  saveVersionBodySchema,
  simulationIdParamsSchema,
  versionParamsSchema,
} from './schemas/productSchemas';

/**
 * Oportunidades › Novos Produtos (pacote oportunidades). Ler e rodar a prévia é de quem vê a
 * seção; salvar, versionar e arquivar pede `simular_produto`.
 */
export const productRouter = Router();

const canSave = [authenticate, requireCapability('simular_produto')] as const;

productRouter.get(
  '/',
  authenticate,
  validateRequest({ query: listSimulationsQuerySchema }),
  listSimulations,
);
productRouter.post(
  '/',
  ...canSave,
  validateRequest({ body: createSimulationBodySchema }),
  createSimulation,
);
productRouter.get(
  '/defaults',
  authenticate,
  validateRequest({ query: defaultsQuerySchema }),
  getDefaults,
);
productRouter.post('/run', authenticate, validateRequest({ body: runBodySchema }), runSimulation);
productRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: simulationIdParamsSchema }),
  getSimulation,
);
productRouter.get(
  '/:id/versions/:numero',
  authenticate,
  validateRequest({ params: versionParamsSchema }),
  getSimulation,
);
productRouter.post(
  '/:id/versions',
  ...canSave,
  validateRequest({ params: simulationIdParamsSchema, body: saveVersionBodySchema }),
  saveVersion,
);
productRouter.post(
  '/:id/archive',
  ...canSave,
  validateRequest({ params: simulationIdParamsSchema }),
  archiveSimulation,
);
productRouter.post(
  '/:id/unarchive',
  ...canSave,
  validateRequest({ params: simulationIdParamsSchema }),
  unarchiveSimulation,
);
