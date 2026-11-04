import { Router } from 'express';

import { authenticate, authorize, validateRequest } from '../../../api/middlewares';

import {
  createPermission,
  deletePermission,
  getPermission,
  listPermissions,
  updatePermission,
} from './controllers/permissionController';
import {
  createPermissionBodySchema,
  permissionIdParamsSchema,
  updatePermissionBodySchema,
} from './schemas/permissionSchemas';

export const permissionRouter = Router();

const requireAdmin = [authenticate, authorize('Administrador')];

permissionRouter.get('/', ...requireAdmin, listPermissions);

permissionRouter.get(
  '/:id',
  ...requireAdmin,
  validateRequest({ params: permissionIdParamsSchema }),
  getPermission,
);

permissionRouter.post(
  '/',
  ...requireAdmin,
  validateRequest({ body: createPermissionBodySchema }),
  createPermission,
);

permissionRouter.patch(
  '/:id',
  ...requireAdmin,
  validateRequest({
    params: permissionIdParamsSchema,
    body: updatePermissionBodySchema,
  }),
  updatePermission,
);

permissionRouter.delete(
  '/:id',
  ...requireAdmin,
  validateRequest({ params: permissionIdParamsSchema }),
  deletePermission,
);
