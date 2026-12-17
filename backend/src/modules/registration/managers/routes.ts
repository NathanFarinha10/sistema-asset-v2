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
import { guardManagerOf } from './controllers/scopeGuards';
import {
  documentBodySchema,
  endOfficerBodySchema,
  listManagersQuerySchema,
  managerDetailQuerySchema,
  managerIdParamsSchema,
  officerBodySchema,
  updateManagerBodySchema,
  withdrawBodySchema,
} from './schemas/managerSchemas';
import { ALLOWED_FILE_EXTENSIONS, MAX_FILE_BYTES } from './services/managerService';

/**
 * Cadastro › Gestoras. Todos os perfis leem; escrever e baixar documento pedem `editar_cadastro`.
 * Criar e renomear a gestora (nome e CNPJ) é em Admin › Organização.
 *
 * Escopo por gestora (fase 2): a lista traz só as gestoras de que a pessoa é membro (todas, para
 * quem vê todas); a ficha e toda escrita passam pela guarda (403 `FORA_DA_GESTORA`). Nas rotas de
 * responsável e de documento, a guarda resolve a gestora dona.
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
  guardManagerOf('officer'),
  validateRequest({ params: managerIdParamsSchema, body: endOfficerBodySchema }),
  postEndOfficer,
);
managerRouter.get(
  '/documents/:id/file',
  ...canEdit,
  guardManagerOf('document'),
  validateRequest({ params: managerIdParamsSchema }),
  getDocumentFile,
);
managerRouter.post(
  '/documents/:id/withdraw',
  ...canEdit,
  guardManagerOf('document'),
  validateRequest({ params: managerIdParamsSchema, body: withdrawBodySchema }),
  postWithdrawDocument,
);

managerRouter.get(
  '/:id',
  authenticate,
  guardManagerOf('unit'),
  validateRequest({ params: managerIdParamsSchema, query: managerDetailQuerySchema }),
  getManager,
);
managerRouter.patch(
  '/:id',
  ...canEdit,
  guardManagerOf('unit'),
  validateRequest({ params: managerIdParamsSchema, body: updateManagerBodySchema }),
  updateManager,
);
managerRouter.get(
  '/:id/history',
  authenticate,
  guardManagerOf('unit'),
  validateRequest({ params: managerIdParamsSchema }),
  getHistory,
);
managerRouter.post(
  '/:id/officers',
  ...canEdit,
  guardManagerOf('unit'),
  validateRequest({ params: managerIdParamsSchema, body: officerBodySchema }),
  postOfficer,
);
managerRouter.post(
  '/:id/documents',
  ...canEdit,
  guardManagerOf('unit'),
  upload,
  validateRequest({ params: managerIdParamsSchema, body: documentBodySchema }),
  postDocument,
);
