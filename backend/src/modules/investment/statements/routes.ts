import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getAssignment,
  getConsolidation,
  getEntry,
  getPeriods,
  getTemplate,
  getTemplates,
  postClose,
  postEntry,
  postRecalculate,
  postReopen,
  postEndTemplate,
  postTemplate,
  putAssignment,
  putEntryLines,
  putTemplate,
} from './controllers/statementsController';
import {
  assignmentBodySchema,
  classParamsSchema,
  classPeriodParamsSchema,
  consolidationQuerySchema,
  createTemplateBodySchema,
  idParamsSchema,
  reopenBodySchema,
  saveLinesBodySchema,
  startEntryBodySchema,
  templateBodySchema,
} from './schemas/statementsSchemas';

/**
 * Resultados › Demonstrações (pacote pagina-fundo). Todos leem; criar e editar modelo, atribuí-lo à
 * subclasse, apurar, editar, recalcular, fechar e reabrir pedem `gerir_demonstracoes`.
 */
export const statementsRouter = Router();

const canWrite = [authenticate, requireCapability('gerir_demonstracoes')] as const;

statementsRouter.get('/templates', authenticate, getTemplates);
statementsRouter.post(
  '/templates',
  ...canWrite,
  validateRequest({ body: createTemplateBodySchema }),
  postTemplate,
);
statementsRouter.get(
  '/templates/:id',
  authenticate,
  validateRequest({ params: idParamsSchema }),
  getTemplate,
);
statementsRouter.put(
  '/templates/:id',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: templateBodySchema }),
  putTemplate,
);
statementsRouter.post(
  '/templates/:id/end',
  ...canWrite,
  validateRequest({ params: idParamsSchema }),
  postEndTemplate,
);

statementsRouter.get(
  '/classes/:classId/assignment',
  authenticate,
  validateRequest({ params: classParamsSchema }),
  getAssignment,
);
statementsRouter.put(
  '/classes/:classId/assignment',
  ...canWrite,
  validateRequest({ params: classParamsSchema, body: assignmentBodySchema }),
  putAssignment,
);
statementsRouter.get(
  '/classes/:classId/periods',
  authenticate,
  validateRequest({ params: classParamsSchema }),
  getPeriods,
);
statementsRouter.get(
  '/classes/:classId/entries/:competencia',
  authenticate,
  validateRequest({ params: classPeriodParamsSchema }),
  getEntry,
);
statementsRouter.post(
  '/classes/:classId/entries',
  ...canWrite,
  validateRequest({ params: classParamsSchema, body: startEntryBodySchema }),
  postEntry,
);
statementsRouter.get(
  '/classes/:classId/consolidation',
  authenticate,
  validateRequest({ params: classParamsSchema, query: consolidationQuerySchema }),
  getConsolidation,
);

statementsRouter.post(
  '/entries/:id/recalculate',
  ...canWrite,
  validateRequest({ params: idParamsSchema }),
  postRecalculate,
);
statementsRouter.put(
  '/entries/:id/lines',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: saveLinesBodySchema }),
  putEntryLines,
);
statementsRouter.post(
  '/entries/:id/close',
  ...canWrite,
  validateRequest({ params: idParamsSchema }),
  postClose,
);
statementsRouter.post(
  '/entries/:id/reopen',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: reopenBodySchema }),
  postReopen,
);
