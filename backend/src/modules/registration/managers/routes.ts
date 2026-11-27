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
  getManager,
  listManagers,
  postDocument,
  postEndOfficer,
  postOfficer,
  postWithdrawDocument,
  updateManager,
} from './controllers/managerController';
import {
  documentBodySchema,
  endOfficerBodySchema,
  listManagersQuerySchema,
  managerIdParamsSchema,
  officerBodySchema,
  updateManagerBodySchema,
  withdrawBodySchema,
} from './schemas/managerSchemas';
import { ALLOWED_FILE_EXTENSIONS, MAX_FILE_BYTES } from './services/managerService';

/**
 * Cadastro › Gestoras. Todos os perfis leem; escrever e baixar documento pedem `editar_cadastro`.
 * Criar e renomear a gestora (nome e CNPJ) é em Gestão › Organização.
 */
export const managerRouter = Router();

const canEdit = [authenticate, requireCapability('editar_cadastro')] as const;
const upload = uploadSingleFile('arquivo', {
  maxBytes: MAX_FILE_BYTES,
  extensions: ALLOWED_FILE_EXTENSIONS,
  optional: true,
});

managerRouter.get(
  '/',
  authenticate,
  validateRequest({ query: listManagersQuerySchema }),
  listManagers,
);

// Antes de `/:id`, para "officers" e "documents" não serem lidos como id.
managerRouter.post(
  '/officers/:id/end',
  ...canEdit,
  validateRequest({ params: managerIdParamsSchema, body: endOfficerBodySchema }),
  postEndOfficer,
);
managerRouter.get(
  '/documents/:id/file',
  ...canEdit,
  validateRequest({ params: managerIdParamsSchema }),
  getDocumentFile,
);
managerRouter.post(
  '/documents/:id/withdraw',
  ...canEdit,
  validateRequest({ params: managerIdParamsSchema, body: withdrawBodySchema }),
  postWithdrawDocument,
);

managerRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: managerIdParamsSchema }),
  getManager,
);
managerRouter.patch(
  '/:id',
  ...canEdit,
  validateRequest({ params: managerIdParamsSchema, body: updateManagerBodySchema }),
  updateManager,
);
managerRouter.get(
  '/:id/history',
  authenticate,
  validateRequest({ params: managerIdParamsSchema }),
  getHistory,
);
managerRouter.post(
  '/:id/officers',
  ...canEdit,
  validateRequest({ params: managerIdParamsSchema, body: officerBodySchema }),
  postOfficer,
);
managerRouter.post(
  '/:id/documents',
  ...canEdit,
  upload,
  validateRequest({ params: managerIdParamsSchema, body: documentBodySchema }),
  postDocument,
);
