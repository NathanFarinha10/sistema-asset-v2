import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  closeNode,
  createNode,
  endFundClassification,
  endInstrumentClassification,
  getClassification,
  setCategoryDefault,
  setFundClassification,
  setInstrumentClassification,
  updateNode,
} from './controllers/classificationController';
import {
  categoryDefaultBodySchema,
  createNodeBodySchema,
  fundClassificationBodySchema,
  idParamsSchema,
  instrumentClassificationBodySchema,
  updateNodeBodySchema,
} from './schemas/classificationSchemas';

/**
 * Cadastro › Classificações (ADR 0012, fase 2): classes de ativo e os outros eixos, o padrão
 * de cada categoria, as exceções por ativo e o mandato dos fundos. Ler é livre para quem está
 * logado; mudar pede `editar_classificacao`.
 */
export const classificationRouter = Router();

const canEdit = [authenticate, requireCapability('editar_classificacao')];
const byId = validateRequest({ params: idParamsSchema });

classificationRouter.get('/', authenticate, getClassification);

classificationRouter.post(
  '/nodes',
  ...canEdit,
  validateRequest({ body: createNodeBodySchema }),
  createNode,
);
classificationRouter.patch(
  '/nodes/:id',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: updateNodeBodySchema }),
  updateNode,
);
classificationRouter.post('/nodes/:id/close', ...canEdit, byId, closeNode);

classificationRouter.post(
  '/category-defaults',
  ...canEdit,
  validateRequest({ body: categoryDefaultBodySchema }),
  setCategoryDefault,
);

classificationRouter.post(
  '/instrument-classifications',
  ...canEdit,
  validateRequest({ body: instrumentClassificationBodySchema }),
  setInstrumentClassification,
);
classificationRouter.post(
  '/instrument-classifications/:id/end',
  ...canEdit,
  byId,
  endInstrumentClassification,
);

classificationRouter.post(
  '/fund-classifications',
  ...canEdit,
  validateRequest({ body: fundClassificationBodySchema }),
  setFundClassification,
);
classificationRouter.post('/fund-classifications/:id/end', ...canEdit, byId, endFundClassification);
