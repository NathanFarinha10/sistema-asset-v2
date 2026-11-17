import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import * as c from './controllers/pipelineController';
import {
  areaQuerySchema,
  fundAreaQuerySchema,
  createOpportunityBodySchema,
  createStructuringBodySchema,
  createTargetBodySchema,
  idParamsSchema,
  markOperationalBodySchema,
  moveStageBodySchema,
  peopleQuerySchema,
  updateActivityBodySchema,
  updateOpportunityBodySchema,
  updateStructuringBodySchema,
} from './schemas/pipelineSchemas';

/**
 * Oportunidades › Investment Solutions e Fundos Discricionários (pacote oportunidades). Ler é de
 * quem vê a seção; escrever pede `gerir_oportunidades`. Toda escrita passa por esta trava (a
 * armadilha 1 do pacote eram escritas sem trava).
 */
export const pipelineRouter = Router();

const canEdit = [authenticate, requireCapability('gerir_oportunidades')] as const;
const area = validateRequest({ query: areaQuerySchema });
const fundArea = validateRequest({ query: fundAreaQuerySchema });
const id = validateRequest({ params: idParamsSchema });

pipelineRouter.get('/options', authenticate, c.getOptions);
pipelineRouter.get(
  '/people',
  authenticate,
  validateRequest({ query: peopleQuerySchema }),
  c.searchPeople,
);

pipelineRouter.get('/opportunities', authenticate, area, c.listOpportunities);
pipelineRouter.post(
  '/opportunities',
  ...canEdit,
  validateRequest({ body: createOpportunityBodySchema }),
  c.createOpportunity,
);
pipelineRouter.get('/opportunities/:id', authenticate, id, c.getOpportunity);
pipelineRouter.patch(
  '/opportunities/:id',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: updateOpportunityBodySchema }),
  c.updateOpportunity,
);
pipelineRouter.post(
  '/opportunities/:id/stage',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: moveStageBodySchema }),
  c.moveOpportunity,
);

pipelineRouter.get('/structuring', authenticate, fundArea, c.listStructuring);
pipelineRouter.post(
  '/structuring',
  ...canEdit,
  validateRequest({ body: createStructuringBodySchema }),
  c.createStructuring,
);
pipelineRouter.post(
  '/structuring/activities/:id',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: updateActivityBodySchema }),
  c.updateActivity,
);
pipelineRouter.get('/structuring/:id', authenticate, id, c.getStructuring);
pipelineRouter.patch(
  '/structuring/:id',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: updateStructuringBodySchema }),
  c.updateStructuring,
);

pipelineRouter.get('/operational', authenticate, fundArea, c.listOperational);
pipelineRouter.post(
  '/operational',
  ...canEdit,
  validateRequest({ body: markOperationalBodySchema }),
  c.markOperational,
);
pipelineRouter.post('/operational/:id/unmark', ...canEdit, id, c.unmarkOperational);

pipelineRouter.get('/targets', authenticate, c.listTargets);
pipelineRouter.post(
  '/targets',
  ...canEdit,
  validateRequest({ body: createTargetBodySchema }),
  c.createTarget,
);
pipelineRouter.post('/targets/:id/end', ...canEdit, id, c.endTarget);
