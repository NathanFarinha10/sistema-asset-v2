import { Router } from 'express';

import { authenticate, authorize, validateRequest } from '../../../api/middlewares';

import {
  deleteException,
  deleteRole,
  getMe,
  getPerson,
  getPolicy,
  putException,
  putRoleCapability,
  putRolePage,
} from './controllers/accessController';
import {
  exceptionBodySchema,
  meQuerySchema,
  personCapabilityParamsSchema,
  personParamsSchema,
  roleCapabilityBodySchema,
  roleCapabilityParamsSchema,
  roleParamsSchema,
  rolePageBodySchema,
  rolePageParamsSchema,
} from './schemas/accessSchemas';

/**
 * Gestão › Usuários e Acessos: quem vê o quê e quem edita o quê. A leitura do próprio acesso
 * (`/me`) é de qualquer pessoa logada; o resto é só do Administrador. O que o Administrador muda
 * vale na hora, por cima do padrão do código (`shared/domain/capabilities.ts`).
 */
export const accessRouter = Router();

const requireAdmin = [authenticate, authorize('Administrador')] as const;

accessRouter.get('/me', authenticate, validateRequest({ query: meQuerySchema }), getMe);

accessRouter.get('/policy', ...requireAdmin, getPolicy);

accessRouter.put(
  '/roles/:papel/capabilities/:capacidade',
  ...requireAdmin,
  validateRequest({ params: roleCapabilityParamsSchema, body: roleCapabilityBodySchema }),
  putRoleCapability,
);

accessRouter.put(
  '/roles/:papel/pages/:pagina_id',
  ...requireAdmin,
  validateRequest({ params: rolePageParamsSchema, body: rolePageBodySchema }),
  putRolePage,
);

accessRouter.delete(
  '/roles/:papel',
  ...requireAdmin,
  validateRequest({ params: roleParamsSchema }),
  deleteRole,
);

accessRouter.get(
  '/users/:id',
  ...requireAdmin,
  validateRequest({ params: personParamsSchema }),
  getPerson,
);

accessRouter.put(
  '/users/:id/capabilities/:capacidade',
  ...requireAdmin,
  validateRequest({ params: personCapabilityParamsSchema, body: exceptionBodySchema }),
  putException,
);

accessRouter.delete(
  '/users/:id/capabilities/:capacidade',
  ...requireAdmin,
  validateRequest({ params: personCapabilityParamsSchema }),
  deleteException,
);
