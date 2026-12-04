import { Router } from 'express';

import {
  authenticate,
  requireCapability,
  uploadSingleFile,
  validateRequest,
} from '../../../api/middlewares';

import {
  getDocumentFile,
  getHistory,
  getProvider,
  listProviders,
  postContact,
  postContract,
  postDocument,
  postEndContact,
  postProvider,
  postTerminateContract,
  postWithdrawDocument,
  updateProvider,
} from './controllers/providerController';
import {
  cnpjParamsSchema,
  contactBodySchema,
  contractBodySchema,
  createProviderBodySchema,
  documentBodySchema,
  endContactBodySchema,
  idParamsSchema,
  listProvidersQuerySchema,
  terminateContractBodySchema,
  updateProviderBodySchema,
  withdrawBodySchema,
} from './schemas/providerSchemas';
import { ALLOWED_FILE_EXTENSIONS, MAX_FILE_BYTES } from './services/providerService';

/**
 * Cadastro › Prestadores. Todos os perfis leem; escrever e baixar documento pedem `editar_cadastro`.
 * O prestador é o CNPJ: nasce na primeira escrita sobre ele ou pelo cadastro direto.
 */
export const providerRouter = Router();

const canEdit = [authenticate, requireCapability('editar_cadastro')] as const;
const upload = uploadSingleFile('arquivo', {
  maxBytes: MAX_FILE_BYTES,
  extensions: ALLOWED_FILE_EXTENSIONS,
  optional: true,
});

providerRouter.get(
  '/',
  authenticate,
  validateRequest({ query: listProvidersQuerySchema }),
  listProviders,
);
providerRouter.post(
  '/',
  ...canEdit,
  validateRequest({ body: createProviderBodySchema }),
  postProvider,
);

// Antes de `/:cnpj`, para "contacts", "contracts" e "documents" não serem lidos como CNPJ.
providerRouter.post(
  '/contacts/:id/end',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: endContactBodySchema }),
  postEndContact,
);
providerRouter.post(
  '/contracts/:id/terminate',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: terminateContractBodySchema }),
  postTerminateContract,
);
providerRouter.get(
  '/documents/:id/file',
  ...canEdit,
  validateRequest({ params: idParamsSchema }),
  getDocumentFile,
);
providerRouter.post(
  '/documents/:id/withdraw',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: withdrawBodySchema }),
  postWithdrawDocument,
);

providerRouter.get(
  '/:cnpj',
  authenticate,
  validateRequest({ params: cnpjParamsSchema }),
  getProvider,
);
providerRouter.patch(
  '/:cnpj',
  ...canEdit,
  validateRequest({ params: cnpjParamsSchema, body: updateProviderBodySchema }),
  updateProvider,
);
providerRouter.get(
  '/:cnpj/history',
  authenticate,
  validateRequest({ params: cnpjParamsSchema }),
  getHistory,
);
providerRouter.post(
  '/:cnpj/contacts',
  ...canEdit,
  validateRequest({ params: cnpjParamsSchema, body: contactBodySchema }),
  postContact,
);
providerRouter.post(
  '/:cnpj/contracts',
  ...canEdit,
  validateRequest({ params: cnpjParamsSchema, body: contractBodySchema }),
  postContract,
);
providerRouter.post(
  '/:cnpj/documents',
  ...canEdit,
  upload,
  validateRequest({ params: cnpjParamsSchema, body: documentBodySchema }),
  postDocument,
);
