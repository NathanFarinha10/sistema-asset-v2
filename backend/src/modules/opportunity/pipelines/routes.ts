import { Router } from 'express';

import {
  authenticate,
  requireCapability,
  uploadSingleFile,
  validateRequest,
} from '../../../api/middlewares';

import * as c from './controllers/pipelineController';
import * as p from './controllers/prospectController';
import { registerPipelineListeners } from './listeners';
import {
  classQuerySchema,
  createProspectBodySchema,
  moveProspectBodySchema,
  opinionBodySchema,
  updateProspectBodySchema,
} from './schemas/prospectSchemas';
import {
  approvalBodySchema,
  areaQuerySchema,
  assignBodySchema,
  checklistBodySchema,
  documentBodySchema,
  fundAreaQuerySchema,
  createOpportunityBodySchema,
  createTargetBodySchema,
  deleteBodySchema,
  idParamsSchema,
  markOperationalBodySchema,
  moveStageBodySchema,
  participantBodySchema,
  peopleQuerySchema,
  revokeApprovalBodySchema,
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
export { stageApprovalExecutor } from './services/stageApprovalExecutor';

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

/* Novos Ativos: escrever pede `analisar_novos_ativos` (a gestão e quem analisa, 17/11/2026). */
const canAnalyze = [authenticate, requireCapability('analisar_novos_ativos')] as const;
pipelineRouter.get('/prospects/classes', authenticate, p.getClasses);
pipelineRouter.get(
  '/prospects',
  authenticate,
  validateRequest({ query: classQuerySchema }),
  p.listProspects,
);
pipelineRouter.post(
  '/prospects',
  ...canAnalyze,
  validateRequest({ body: createProspectBodySchema }),
  p.createProspect,
);
pipelineRouter.get('/prospects/:id', authenticate, id, p.getProspect);
pipelineRouter.patch(
  '/prospects/:id',
  ...canAnalyze,
  validateRequest({ params: idParamsSchema, body: updateProspectBodySchema }),
  p.updateProspect,
);
pipelineRouter.post(
  '/prospects/:id/stage',
  ...canAnalyze,
  validateRequest({ params: idParamsSchema, body: moveProspectBodySchema }),
  p.moveProspect,
);
pipelineRouter.post(
  '/prospects/:id/delete',
  ...canAnalyze,
  validateRequest({ params: idParamsSchema, body: deleteBodySchema }),
  p.deleteProspect,
);
pipelineRouter.post(
  '/prospects/:id/opinions',
  ...canAnalyze,
  validateRequest({ params: idParamsSchema, body: opinionBodySchema }),
  p.addOpinion,
);
pipelineRouter.post(
  '/prospects/:id/assign',
  ...canAnalyze,
  validateRequest({ params: idParamsSchema, body: assignBodySchema }),
  p.assignProspect,
);
pipelineRouter.post(
  '/prospects/:id/documents',
  ...canAnalyze,
  upload,
  validateRequest({ params: idParamsSchema, body: documentBodySchema }),
  p.addProspectDocument,
);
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
  '/opportunities/:id/assign',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: assignBodySchema }),
  c.assignOpportunity,
);
pipelineRouter.post(
  '/opportunities/:id/approvals',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: approvalBodySchema }),
  c.requestApproval,
);
pipelineRouter.post(
  '/approvals/:id/revoke',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: revokeApprovalBodySchema }),
  c.revokeApproval,
);
pipelineRouter.post(
  '/opportunities/:id/checklist',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: checklistBodySchema }),
  c.setChecklist,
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
  '/opportunities/:id/delete',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: deleteBodySchema }),
  c.deleteOpportunity,
);
pipelineRouter.post(
  '/opportunities/:id/stage',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: moveStageBodySchema }),
  c.moveOpportunity,
);

pipelineRouter.get('/structuring', authenticate, fundArea, c.listStructuring);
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
