import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  createGroup,
  createIssuer,
  endGroup,
  endIssuer,
  getHistory,
  getIssuer,
  getOptions,
  listIssuers,
  updateGroup,
  updateIssuer,
} from './controllers/issuerController';
import {
  createIssuerBodySchema,
  groupBodySchema,
  groupIdParamsSchema,
  issuerDetailQuerySchema,
  issuerIdParamsSchema,
  listIssuersQuerySchema,
  updateGroupBodySchema,
  updateIssuerBodySchema,
} from './schemas/issuerSchemas';

/**
 * Cadastro › Emissores e grupos. Todos os perfis leem; escrever pede `editar_cadastro`. O
 * grupo econômico, o setor e o rating público nascem aqui: o sistema anterior só tinha o CNPJ
 * (pacote cadastro-mestre).
 */
export const issuerRouter = Router();

const canEdit = [authenticate, requireCapability('editar_cadastro')] as const;

issuerRouter.get(
  '/',
  authenticate,
  validateRequest({ query: listIssuersQuerySchema }),
  listIssuers,
);
issuerRouter.post('/', ...canEdit, validateRequest({ body: createIssuerBodySchema }), createIssuer);

// Antes de `/:id`, para "options" e "groups" não serem lidos como id.
issuerRouter.get('/options', authenticate, getOptions);
issuerRouter.post('/groups', ...canEdit, validateRequest({ body: groupBodySchema }), createGroup);
issuerRouter.patch(
  '/groups/:id',
  ...canEdit,
  validateRequest({ params: groupIdParamsSchema, body: updateGroupBodySchema }),
  updateGroup,
);
issuerRouter.post(
  '/groups/:id/end',
  ...canEdit,
  validateRequest({ params: groupIdParamsSchema }),
  endGroup,
  endIssuer,
);

issuerRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: issuerIdParamsSchema, query: issuerDetailQuerySchema }),
  getIssuer,
);
issuerRouter.patch(
  '/:id',
  ...canEdit,
  validateRequest({ params: issuerIdParamsSchema, body: updateIssuerBodySchema }),
  updateIssuer,
);
issuerRouter.post(
  '/:id/end',
  ...canEdit,
  validateRequest({ params: issuerIdParamsSchema }),
  endIssuer,
);
issuerRouter.get(
  '/:id/history',
  authenticate,
  validateRequest({ params: issuerIdParamsSchema }),
  getHistory,
);
