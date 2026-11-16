import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getInstrument,
  getLineDraft,
  listInstruments,
  listUnionProposals,
} from './controllers/instrumentController';
import {
  addIdentifier,
  createInstrument,
  decideProposal,
  endIdentifier,
  endInstrument,
  getRecord,
  requestMerge,
  requestSplit,
  updateInstrument,
} from './controllers/instrumentWriteController';
import {
  createInstrumentBodySchema,
  identifierBodySchema,
  identifierParamsSchema,
  idParamsSchema,
  instrumentDetailQuerySchema,
  instrumentIdParamsSchema,
  lineDraftQuerySchema,
  listInstrumentsQuerySchema,
  listUnionProposalsQuerySchema,
  mergeBodySchema,
  proposalDecisionBodySchema,
  reasonBodySchema,
  updateInstrumentBodySchema,
} from './schemas/instrumentSchemas';

/**
 * Cadastro › Instrumentos. Todos os perfis leem o cadastro (arquitetura de páginas › quem vê o
 * quê); escrever pede `editar_cadastro`. Editar campo e identificador vale na hora, com autor
 * e histórico; unir e separar abrem pedido em Atividades › Aprovações (ADR 0005).
 */
export const instrumentRouter = Router();

const canEdit = [authenticate, requireCapability('editar_cadastro')] as const;

instrumentRouter.get(
  '/',
  authenticate,
  validateRequest({ query: listInstrumentsQuerySchema }),
  listInstruments,
);
instrumentRouter.post(
  '/',
  ...canEdit,
  validateRequest({ body: createInstrumentBodySchema }),
  createInstrument,
);

// Antes de `/:id`, para "draft", "union-proposals" e "merges" não serem lidos como id.
instrumentRouter.get(
  '/draft',
  authenticate,
  validateRequest({ query: lineDraftQuerySchema }),
  getLineDraft,
);
instrumentRouter.get(
  '/union-proposals',
  authenticate,
  validateRequest({ query: listUnionProposalsQuerySchema }),
  listUnionProposals,
);
instrumentRouter.post(
  '/union-proposals/:id/decision',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: proposalDecisionBodySchema }),
  decideProposal,
);
instrumentRouter.post(
  '/merges/:id/split',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: reasonBodySchema }),
  requestSplit,
);

instrumentRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: instrumentIdParamsSchema, query: instrumentDetailQuerySchema }),
  getInstrument,
);
instrumentRouter.patch(
  '/:id',
  ...canEdit,
  validateRequest({ params: instrumentIdParamsSchema, body: updateInstrumentBodySchema }),
  updateInstrument,
);
instrumentRouter.get(
  '/:id/record',
  authenticate,
  validateRequest({ params: instrumentIdParamsSchema }),
  getRecord,
);
instrumentRouter.post(
  '/:id/identifiers',
  ...canEdit,
  validateRequest({ params: instrumentIdParamsSchema, body: identifierBodySchema }),
  addIdentifier,
);
instrumentRouter.post(
  '/:id/identifiers/:identifierId/end',
  ...canEdit,
  validateRequest({ params: identifierParamsSchema }),
  endIdentifier,
);
instrumentRouter.post(
  '/:id/end',
  ...canEdit,
  validateRequest({ params: instrumentIdParamsSchema }),
  endInstrument,
);
instrumentRouter.post(
  '/:id/merge',
  ...canEdit,
  validateRequest({ params: instrumentIdParamsSchema, body: mergeBodySchema }),
  requestMerge,
);

/** Os executores dos pedidos de união e de separação, para o `app.ts` registrar. */
export { mergeExecutor, splitExecutor } from './services/instrumentWriteService';
