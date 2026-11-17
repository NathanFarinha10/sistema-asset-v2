import { Router } from 'express';

import {
  authenticate,
  requireCapability,
  uploadSingleFile,
  validateRequest,
} from '../../../api/middlewares';

import * as c from './controllers/pipelineController';
import { registerPipelineListeners } from './listeners';
import {
  areaQuerySchema,
  documentBodySchema,
  fundAreaQuerySchema,
  createOpportunityBodySchema,
  createStructuringBodySchema,
  createTargetBodySchema,
  idParamsSchema,
  markOperationalBodySchema,
  moveStageBodySchema,
  participantBodySchema,
  peopleQuerySchema,
  updateActivityBodySchema,
  updateOpportunityBodySchema,
  updateStructuringBodySchema,
  viabilityBodySchema,
  withdrawBodySchema,
} from './schemas/pipelineSchemas';
import { ALLOWED_FILE_EXTENSIONS, MAX_FILE_BYTES } from './services/pipelineService';

/**
 * Oportunidades › Investment Solutions, Fundos Discricionários e Relações com Investidores
 * (pacote oportunidades). Ler é de quem vê a seção; escrever pede `gerir_oportunidades`. Toda
 * escrita passa por esta trava (a armadilha 1 do pacote eram escritas sem trava).
 */
export const pipelineRouter = Router();

registerPipelineListeners();

const canEdit = [authenticate, requireCapability('gerir_oportunidades')] as const;
const area = validateRequest({ query: areaQuerySchema });
const fundArea = validateRequest({ query: fundAreaQuerySchema });
const id = validateRequest({ params: idParamsSchema });
const upload = uploadSingleFile('arquivo', {
  maxBytes: MAX_FILE_BYTES,
  extensions: ALLOWED_FILE_EXTENSIONS,
  optional: true,
});

pipelineRouter.get('/options', authenticate, c.getOptions);
pipelineRouter.get(
  '/people',
  authenticate,
  validateRequest({ query: peopleQuerySchema }),
  c.searchPeople,
);

pipelineRouter.get('/opportunities', authenticate, area, c.listOpportunities);
pipelineRouter.get('/opportunities/reading', authenticate, area, c.getReading);
pipelineRouter.post(
  '/opportunities/:id/viability',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: viabilityBodySchema }),
  c.addViability,
);
pipelineRouter.post(
  '/opportunities/:id/documents',
  ...canEdit,
  upload,
  validateRequest({ params: idParamsSchema, body: documentBodySchema }),
  c.addOpportunityDocument,
);
pipelineRouter.post(
  '/opportunities/:id/participants',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: participantBodySchema }),
  c.addOpportunityParticipant,
);
pipelineRouter.get('/documents/:id/file', authenticate, id, c.getDocumentFile);
pipelineRouter.post(
  '/documents/:id/withdraw',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: withdrawBodySchema }),
  c.withdrawDocument,
);
pipelineRouter.post('/participants/:id/remove', ...canEdit, id, c.removeParticipant);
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
pipelineRouter.post(
  '/structuring/:id/documents',
  ...canEdit,
  upload,
  validateRequest({ params: idParamsSchema, body: documentBodySchema }),
  c.addStructuringDocument,
);
pipelineRouter.post(
  '/structuring/:id/participants',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: participantBodySchema }),
  c.addStructuringParticipant,
);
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
