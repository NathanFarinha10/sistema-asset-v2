import { Router } from 'express';

import {
  authenticate,
  requireCapability,
  uploadSingleFile,
  validateRequest,
} from '../../../api/middlewares';

import { getOwnership, updateOwnership } from './controllers/instrumentOwnershipController';
import {
  getDocumentFile,
  getProfile,
  listDocuments,
  postDocument,
  updateProfile,
  withdrawDocument,
} from './controllers/instrumentProfileController';

import {
  getInstrument,
  getLineDraft,
  getProspectDraft,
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
  documentIdParamsSchema,
  identifierBodySchema,
  instrumentDocumentBodySchema,
  identifierParamsSchema,
  idParamsSchema,
  instrumentDetailQuerySchema,
  instrumentIdParamsSchema,
  lineDraftQuerySchema,
  listInstrumentsQuerySchema,
  listUnionProposalsQuerySchema,
  mergeBodySchema,
  proposalDecisionBodySchema,
  prospectDraftQuerySchema,
  reasonBodySchema,
  updateInstrumentBodySchema,
  updateOwnershipBodySchema,
  updateProfileBodySchema,
  withdrawDocumentBodySchema,
} from './schemas/instrumentSchemas';
import { ALLOWED_FILE_EXTENSIONS, MAX_FILE_BYTES } from './services/instrumentProfileService';

/**
 * Cadastro › Instrumentos. Todos os perfis leem o cadastro (arquitetura de páginas › quem vê o
 * quê); escrever pede `editar_cadastro`. Editar campo e identificador vale na hora, com autor
 * e histórico; unir e separar abrem pedido em Atividades › Aprovações (ADR 0005).
 */
export const instrumentRouter = Router();

const canEdit = [authenticate, requireCapability('editar_cadastro')] as const;
const upload = uploadSingleFile('arquivo', {
  maxBytes: MAX_FILE_BYTES,
  extensions: ALLOWED_FILE_EXTENSIONS,
  optional: true,
});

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

// Antes de `/:id`, para "draft", "documents", "union-proposals" e "merges" não serem lidos
// como id. Ler o cadastro (e baixar o documento) é de todos; escrever pede `editar_cadastro`.
instrumentRouter.get(
  '/documents/:id/file',
  authenticate,
  validateRequest({ params: documentIdParamsSchema }),
  getDocumentFile,
);
instrumentRouter.post(
  '/documents/:id/withdraw',
  ...canEdit,
  validateRequest({ params: documentIdParamsSchema, body: withdrawDocumentBodySchema }),
  withdrawDocument,
);
instrumentRouter.get(
  '/draft',
  authenticate,
  validateRequest({ query: lineDraftQuerySchema }),
  getLineDraft,
);
// O Novo instrumento a partir de um ativo em análise de Oportunidades › Novos Ativos.
instrumentRouter.get(
  '/draft-from-prospect',
  ...canEdit,
  validateRequest({ query: prospectDraftQuerySchema }),
  getProspectDraft,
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
instrumentRouter.get(
  '/:id/profile',
  authenticate,
  validateRequest({ params: instrumentIdParamsSchema }),
  getProfile,
);
instrumentRouter.patch(
  '/:id/profile',
  ...canEdit,
  validateRequest({ params: instrumentIdParamsSchema, body: updateProfileBodySchema }),
  updateProfile,
);
instrumentRouter.get(
  '/:id/ownership',
  authenticate,
  validateRequest({ params: instrumentIdParamsSchema, query: instrumentDetailQuerySchema }),
  getOwnership,
);
instrumentRouter.put(
  '/:id/ownership',
  ...canEdit,
  validateRequest({ params: instrumentIdParamsSchema, body: updateOwnershipBodySchema }),
  updateOwnership,
);
instrumentRouter.get(
  '/:id/documents',
  authenticate,
  validateRequest({ params: instrumentIdParamsSchema }),
  listDocuments,
);
instrumentRouter.post(
  '/:id/documents',
  ...canEdit,
  upload,
  validateRequest({ params: instrumentIdParamsSchema, body: instrumentDocumentBodySchema }),
  postDocument,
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
