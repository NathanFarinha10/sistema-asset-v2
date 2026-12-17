import { Router } from 'express';

import {
  authenticate,
  guardFundScope,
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
import { guardFundOf } from './controllers/scopeGuards';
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
  fundDocumentsQuerySchema,
  updateFeeTypeBodySchema,
  withdrawDocumentBodySchema,
} from './schemas/fundExtrasSchemas';
import { ALLOWED_FILE_EXTENSIONS, MAX_FILE_BYTES } from './services/fundExtrasService';

/**
 * Cadastro › Fundos e subclasses. Todos os perfis leem; escrever pede `editar_cadastro`. Tudo vale
 * na hora, com autor e histórico, menos o tipo de uma subclasse existente, que abre pedido em
 * Atividades › Aprovações (ADR 0005, fase C).
 *
 * Escopo por gestora (fase 2): o fundo é da gestora da ficha vigente. A lista traz só os fundos das
 * gestoras da pessoa; toda rota de um fundo passa pela guarda (403 `FORA_DA_GESTORA`). Nas rotas
 * cujo `:id` é de um recurso do fundo (subclasse, taxa, prestador, documento, correspondência), a
 * guarda resolve o fundo dono. O catálogo de tipos de taxa e os usuários seguem abertos.
 */
export const fundRouter = Router();

const canEdit = [authenticate, requireCapability('editar_cadastro')] as const;
/** O `:id` destas rotas é o id de um fundo. */
const ofFund = guardFundScope({ params: ['id'] });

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
  guardFundOf('fee'),
  validateRequest({ params: feeIdParamsSchema, body: endFeeBodySchema }),
  postEndFee,
);
fundRouter.post(
  '/providers/:id/end',
  ...canEdit,
  guardFundOf('provider'),
  validateRequest({ params: feeIdParamsSchema, body: endFeeBodySchema }),
  postEndExtraProvider,
);
fundRouter.get(
  '/documents/:id/file',
  ...canEdit,
  guardFundOf('document'),
  validateRequest({ params: documentIdParamsSchema }),
  getFundDocumentFile,
);
fundRouter.post(
  '/documents/:id/withdraw',
  ...canEdit,
  guardFundOf('document'),
  validateRequest({ params: documentIdParamsSchema, body: withdrawDocumentBodySchema }),
  postWithdrawFundDocument,
);

// Antes de `/:id`, para "subclasses" não ser lido como id de fundo.
fundRouter.patch(
  '/classes/:id',
  ...canEdit,
  guardFundOf('class'),
  validateRequest({ params: classIdParamsSchema, body: updateClassBodySchema }),
  updateClass,
);
fundRouter.post(
  '/classes/:id/end',
  ...canEdit,
  guardFundOf('class'),
  validateRequest({ params: classIdParamsSchema, body: endClassBodySchema }),
  endClass,
);
fundRouter.post(
  '/classes/:id/kind',
  ...canEdit,
  guardFundOf('class'),
  validateRequest({ params: classIdParamsSchema, body: classKindBodySchema }),
  requestClassKind,
);

fundRouter.post(
  '/classes/:id/labels',
  ...canEdit,
  guardFundOf('class'),
  validateRequest({ params: classIdParamsSchema, body: labelBodySchema }),
  addClassLabel,
);
fundRouter.post(
  '/classes/identifiers/:id/end',
  ...canEdit,
  guardFundOf('classIdentifier'),
  validateRequest({ params: identifierIdParamsSchema }),
  endClassIdentifier,
);
fundRouter.post(
  '/identifiers/:id/end',
  ...canEdit,
  guardFundOf('fundIdentifier'),
  validateRequest({ params: identifierIdParamsSchema }),
  endFundIdentifier,
);

fundRouter.get(
  '/:id',
  authenticate,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, query: fundDetailQuerySchema }),
  getFund,
);
fundRouter.patch(
  '/:id',
  ...canEdit,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, body: updateFundBodySchema }),
  updateFund,
);
fundRouter.get(
  '/:id/history',
  authenticate,
  ofFund,
  validateRequest({ params: fundIdParamsSchema }),
  getFundHistory,
);
fundRouter.post(
  '/:id/end',
  ...canEdit,
  ofFund,
  validateRequest({ params: fundIdParamsSchema }),
  endFund,
);
fundRouter.post(
  '/:id/labels',
  ...canEdit,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, body: labelBodySchema }),
  addFundLabel,
);
fundRouter.post(
  '/:id/classes',
  ...canEdit,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, body: createClassBodySchema }),
  createClass,
);

fundRouter.get(
  '/:id/fees',
  authenticate,
  ofFund,
  validateRequest({ params: fundIdParamsSchema }),
  listFees,
);
fundRouter.post(
  '/:id/fees',
  ...canEdit,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, body: createFeeBodySchema }),
  postFee,
);
fundRouter.get(
  '/:id/providers',
  authenticate,
  ofFund,
  validateRequest({ params: fundIdParamsSchema }),
  listExtraProviders,
);
fundRouter.post(
  '/:id/providers',
  ...canEdit,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, body: extraProviderBodySchema }),
  postExtraProvider,
);
fundRouter.get(
  '/:id/documents',
  authenticate,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, query: fundDocumentsQuerySchema }),
  listFundDocuments,
);
fundRouter.post(
  '/:id/documents',
  ...canEdit,
  ofFund,
  upload,
  validateRequest({ params: fundIdParamsSchema, body: fundDocumentBodySchema }),
  postFundDocument,
);

// As contas do fundo: a rota leva o fundo, e a conta só se mexe pelo fundo dono.
fundRouter.post(
  '/:id/accounts',
  ...canEdit,
  ofFund,
  validateRequest({ params: fundIdParamsSchema, body: createAccountBodySchema }),
  createAccount,
);
fundRouter.patch(
  '/:id/accounts/:contaId',
  ...canEdit,
  ofFund,
  validateRequest({ params: accountParamsSchema, body: updateAccountBodySchema }),
  updateAccount,
);
fundRouter.post(
  '/:id/accounts/:contaId/end',
  ...canEdit,
  ofFund,
  validateRequest({ params: accountParamsSchema, body: endAccountBodySchema }),
  endAccount,
);

/** O executor do pedido de mudança de tipo de subclasse, para o `app.ts` registrar. */
export { classKindExecutor } from './services/fundWriteService';
