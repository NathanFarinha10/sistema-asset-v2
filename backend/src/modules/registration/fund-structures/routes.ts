import { Router } from 'express';

import {
  authenticate,
  requireCapability,
  uploadSingleFile,
  validateRequest,
} from '../../../api/middlewares';

import { getFund, getFundDraft, listFundUsers, listFunds } from './controllers/fundController';
import {
  getFundDocumentFile,
  listExtraProviders,
  listFeeTypes,
  listFees,
  listFundDocuments,
  patchFeeType,
  postEndExtraProvider,
  postEndFee,
  postExtraProvider,
  postFee,
  postFeeType,
  postFundDocument,
  postWithdrawFundDocument,
} from './controllers/fundExtrasController';
import {
  addClassLabel,
  addFundLabel,
  createAccount,
  createClass,
  createFund,
  endAccount,
  endClass,
  endClassIdentifier,
  endFund,
  endFundIdentifier,
  getFundHistory,
  requestClassKind,
  updateAccount,
  updateClass,
  updateFund,
} from './controllers/fundWriteController';
import {
  accountParamsSchema,
  classIdParamsSchema,
  createAccountBodySchema,
  classKindBodySchema,
  createClassBodySchema,
  createFundBodySchema,
  endAccountBodySchema,
  endClassBodySchema,
  fundDetailQuerySchema,
  fundDraftQuerySchema,
  fundIdParamsSchema,
  identifierIdParamsSchema,
  labelBodySchema,
  listFundsQuerySchema,
  updateAccountBodySchema,
  updateClassBodySchema,
  updateFundBodySchema,
} from './schemas/fundSchemas';
import {
  createFeeBodySchema,
  createFeeTypeBodySchema,
  documentIdParamsSchema,
  endFeeBodySchema,
  extraProviderBodySchema,
  feeIdParamsSchema,
  fundDocumentBodySchema,
  updateFeeTypeBodySchema,
  withdrawDocumentBodySchema,
} from './schemas/fundExtrasSchemas';
import { ALLOWED_FILE_EXTENSIONS, MAX_FILE_BYTES } from './services/fundExtrasService';

/**
 * Cadastro › Fundos e subclasses. Todos os perfis leem; escrever pede `editar_cadastro`. Tudo vale
 * na hora, com autor e histórico, menos o tipo de uma subclasse existente, que abre pedido em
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

// Antes de `/:id`: os usuários que se escolhe como gestor do fundo.
fundRouter.get('/users', authenticate, listFundUsers);

const upload = uploadSingleFile('arquivo', {
  maxBytes: MAX_FILE_BYTES,
  extensions: ALLOWED_FILE_EXTENSIONS,
  optional: true,
});

// O catálogo de tipos de taxa, as taxas e os documentos do fundo (27/11/2026). Também antes de
// `/:id`, para "fee-types", "fees" e "documents" não serem lidos como id.
fundRouter.get('/fee-types', authenticate, listFeeTypes);
fundRouter.post(
  '/fee-types',
  ...canEdit,
  validateRequest({ body: createFeeTypeBodySchema }),
  postFeeType,
);
fundRouter.patch(
  '/fee-types/:id',
  ...canEdit,
  validateRequest({ params: feeIdParamsSchema, body: updateFeeTypeBodySchema }),
  patchFeeType,
);
fundRouter.post(
  '/fees/:id/end',
  ...canEdit,
  validateRequest({ params: feeIdParamsSchema, body: endFeeBodySchema }),
  postEndFee,
);
fundRouter.post(
  '/providers/:id/end',
  ...canEdit,
  validateRequest({ params: feeIdParamsSchema, body: endFeeBodySchema }),
  postEndExtraProvider,
);
fundRouter.get(
  '/documents/:id/file',
  ...canEdit,
  validateRequest({ params: documentIdParamsSchema }),
  getFundDocumentFile,
);
fundRouter.post(
  '/documents/:id/withdraw',
  ...canEdit,
  validateRequest({ params: documentIdParamsSchema, body: withdrawDocumentBodySchema }),
  postWithdrawFundDocument,
);

// Antes de `/:id`, para "subclasses" não ser lido como id de fundo.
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

fundRouter.get(
  '/:id/fees',
  authenticate,
  validateRequest({ params: fundIdParamsSchema }),
  listFees,
);
fundRouter.post(
  '/:id/fees',
  ...canEdit,
  validateRequest({ params: fundIdParamsSchema, body: createFeeBodySchema }),
  postFee,
);
fundRouter.get(
  '/:id/providers',
  authenticate,
  validateRequest({ params: fundIdParamsSchema }),
  listExtraProviders,
);
fundRouter.post(
  '/:id/providers',
  ...canEdit,
  validateRequest({ params: fundIdParamsSchema, body: extraProviderBodySchema }),
  postExtraProvider,
);
fundRouter.get(
  '/:id/documents',
  authenticate,
  validateRequest({ params: fundIdParamsSchema }),
  listFundDocuments,
);
fundRouter.post(
  '/:id/documents',
  ...canEdit,
  upload,
  validateRequest({ params: fundIdParamsSchema, body: fundDocumentBodySchema }),
  postFundDocument,
);

// As contas do fundo: a rota leva o fundo, e a conta só se mexe pelo fundo dono.
fundRouter.post(
  '/:id/accounts',
  ...canEdit,
  validateRequest({ params: fundIdParamsSchema, body: createAccountBodySchema }),
  createAccount,
);
fundRouter.patch(
  '/:id/accounts/:contaId',
  ...canEdit,
  validateRequest({ params: accountParamsSchema, body: updateAccountBodySchema }),
  updateAccount,
);
fundRouter.post(
  '/:id/accounts/:contaId/end',
  ...canEdit,
  validateRequest({ params: accountParamsSchema, body: endAccountBodySchema }),
  endAccount,
);

/** O executor do pedido de mudança de tipo de subclasse, para o `app.ts` registrar. */
export { classKindExecutor } from './services/fundWriteService';
