import { Router } from 'express';

import { authenticate, authorize, validateRequest } from '../../../api/middlewares';

import {
  assignArea,
  assignPermission,
  createUser,
  listUserDirectory,
  listUsers,
  me,
  removeArea,
  removePermission,
  updateUser,
} from './controllers/userController';
import {
  createUserBodySchema,
  listUsersQuerySchema,
  updateUserBodySchema,
  userAreaParamsSchema,
  userIdParamsSchema,
  userPermissionParamsSchema,
} from './schemas/userSchemas';

export const userRouter = Router();

const requireAdmin = [authenticate, authorize('Administrador')];

userRouter.get('/me', authenticate, me);

userRouter.get('/directory', authenticate, listUserDirectory);

userRouter.get('/', ...requireAdmin, validateRequest({ query: listUsersQuerySchema }), listUsers);

userRouter.post('/', ...requireAdmin, validateRequest({ body: createUserBodySchema }), createUser);

userRouter.put(
  '/:id',
  ...requireAdmin,
  validateRequest({ params: userIdParamsSchema, body: updateUserBodySchema }),
  updateUser,
);

userRouter.post(
  '/:id/permissions/:permissionId',
  ...requireAdmin,
  validateRequest({ params: userPermissionParamsSchema }),
  assignPermission,
);

userRouter.delete(
  '/:id/permissions/:permissionId',
  ...requireAdmin,
  validateRequest({ params: userPermissionParamsSchema }),
  removePermission,
);

userRouter.post(
  '/:id/areas/:areaSlug',
  ...requireAdmin,
  validateRequest({ params: userAreaParamsSchema }),
  assignArea,
);

userRouter.delete(
  '/:id/areas/:areaSlug',
  ...requireAdmin,
  validateRequest({ params: userAreaParamsSchema }),
  removeArea,
);
