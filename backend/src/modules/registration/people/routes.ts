import { Router } from 'express';

import {
  authenticate,
  requireCapability,
  uploadSingleFile,
  validateRequest,
} from '../../../api/middlewares';

import {
  createPerson,
  endPerson,
  getDocumentFile,
  getHistory,
  getOptions,
  getPerson,
  listPeople,
  postDocument,
  postEndRole,
  postRole,
  postWithdrawDocument,
  updatePerson,
} from './controllers/personController';
import {
  createPersonBodySchema,
  documentBodySchema,
  endRoleBodySchema,
  listPeopleQuerySchema,
  personIdParamsSchema,
  roleBodySchema,
  updatePersonBodySchema,
  withdrawBodySchema,
} from './schemas/personSchemas';
import { ALLOWED_FILE_EXTENSIONS, MAX_FILE_BYTES } from './services/personService';

/**
 * Cadastro › Pessoas. Todos os perfis leem (o CPF vai mascarado para quem não edita o
 * cadastro); escrever e baixar documento pedem `editar_cadastro`.
 */
export const personRouter = Router();

const canEdit = [authenticate, requireCapability('editar_cadastro')] as const;
const upload = uploadSingleFile('arquivo', {
  maxBytes: MAX_FILE_BYTES,
  extensions: ALLOWED_FILE_EXTENSIONS,
  optional: true,
});

personRouter.get('/', authenticate, validateRequest({ query: listPeopleQuerySchema }), listPeople);
personRouter.post('/', ...canEdit, validateRequest({ body: createPersonBodySchema }), createPerson);

// Antes de `/:id`, para "options", "roles" e "documents" não serem lidos como id.
personRouter.get('/options', authenticate, getOptions);
personRouter.post(
  '/roles/:id/end',
  ...canEdit,
  validateRequest({ params: personIdParamsSchema, body: endRoleBodySchema }),
  postEndRole,
);
personRouter.get(
  '/documents/:id/file',
  ...canEdit,
  validateRequest({ params: personIdParamsSchema }),
  getDocumentFile,
);
personRouter.post(
  '/documents/:id/withdraw',
  ...canEdit,
  validateRequest({ params: personIdParamsSchema, body: withdrawBodySchema }),
  postWithdrawDocument,
);

personRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: personIdParamsSchema }),
  getPerson,
);
personRouter.patch(
  '/:id',
  ...canEdit,
  validateRequest({ params: personIdParamsSchema, body: updatePersonBodySchema }),
  updatePerson,
);
personRouter.get(
  '/:id/history',
  authenticate,
  validateRequest({ params: personIdParamsSchema }),
  getHistory,
);
personRouter.post(
  '/:id/end',
  ...canEdit,
  validateRequest({ params: personIdParamsSchema }),
  endPerson,
);
personRouter.post(
  '/:id/roles',
  ...canEdit,
  validateRequest({ params: personIdParamsSchema, body: roleBodySchema }),
  postRole,
);
personRouter.post(
  '/:id/documents',
  ...canEdit,
  upload,
  validateRequest({ params: personIdParamsSchema, body: documentBodySchema }),
  postDocument,
);
