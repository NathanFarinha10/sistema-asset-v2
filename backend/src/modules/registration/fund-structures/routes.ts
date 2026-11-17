import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import { getFund, getFundDraft, listFunds } from './controllers/fundController';
import {
  addClassLabel,
  addFundLabel,
  createClass,
  createFund,
  endClass,
  endClassIdentifier,
  endFund,
  endFundIdentifier,
  getFundHistory,
  requestClassKind,
  updateClass,
  updateFund,
} from './controllers/fundWriteController';
import {
  classIdParamsSchema,
  classKindBodySchema,
  createClassBodySchema,
  createFundBodySchema,
  endClassBodySchema,
  fundDetailQuerySchema,
  fundDraftQuerySchema,
  fundIdParamsSchema,
  identifierIdParamsSchema,
  labelBodySchema,
  listFundsQuerySchema,
  updateClassBodySchema,
  updateFundBodySchema,
} from './schemas/fundSchemas';

/**
 * Cadastro › Fundos e classes. Todos os perfis leem; escrever pede `editar_cadastro`. Tudo vale
 * na hora, com autor e histórico, menos o tipo de uma classe existente, que abre pedido em
 * Atividades › Aprovações (ADR 0005, fase C).
 */
export const fundRouter = Router();

const canEdit = [authenticate, requireCapability('editar_cadastro')] as const;

fundRouter.get('/', authenticate, validateRequest({ query: listFundsQuerySchema }), listFunds);
fundRouter.post('/', ...canEdit, validateRequest({ body: createFundBodySchema }), createFund);
// Antes de `/:id`: o rascunho do Novo fundo a partir de um fundo em estruturação.
fundRouter.get(
  '/draft',
  ...canEdit,
  validateRequest({ query: fundDraftQuerySchema }),
  getFundDraft,
);

// Antes de `/:id`, para "classes" não ser lido como id de fundo.
fundRouter.patch(
  '/classes/:id',
  ...canEdit,
  validateRequest({ params: classIdParamsSchema, body: updateClassBodySchema }),
  updateClass,
);
fundRouter.post(
  '/classes/:id/end',
  ...canEdit,
  validateRequest({ params: classIdParamsSchema, body: endClassBodySchema }),
  endClass,
);
fundRouter.post(
  '/classes/:id/kind',
  ...canEdit,
  validateRequest({ params: classIdParamsSchema, body: classKindBodySchema }),
  requestClassKind,
);

fundRouter.post(
  '/classes/:id/labels',
  ...canEdit,
  validateRequest({ params: classIdParamsSchema, body: labelBodySchema }),
  addClassLabel,
);
fundRouter.post(
  '/classes/identifiers/:id/end',
  ...canEdit,
  validateRequest({ params: identifierIdParamsSchema }),
  endClassIdentifier,
);
fundRouter.post(
  '/identifiers/:id/end',
  ...canEdit,
  validateRequest({ params: identifierIdParamsSchema }),
  endFundIdentifier,
);

fundRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: fundIdParamsSchema, query: fundDetailQuerySchema }),
  getFund,
);
fundRouter.patch(
  '/:id',
  ...canEdit,
  validateRequest({ params: fundIdParamsSchema, body: updateFundBodySchema }),
  updateFund,
);
fundRouter.get(
  '/:id/history',
  authenticate,
  validateRequest({ params: fundIdParamsSchema }),
  getFundHistory,
);
fundRouter.post('/:id/end', ...canEdit, validateRequest({ params: fundIdParamsSchema }), endFund);
fundRouter.post(
  '/:id/labels',
  ...canEdit,
  validateRequest({ params: fundIdParamsSchema, body: labelBodySchema }),
  addFundLabel,
);
fundRouter.post(
  '/:id/classes',
  ...canEdit,
  validateRequest({ params: fundIdParamsSchema, body: createClassBodySchema }),
  createClass,
);

/** O executor do pedido de mudança de tipo de classe, para o `app.ts` registrar. */
export { classKindExecutor } from './services/fundWriteService';
