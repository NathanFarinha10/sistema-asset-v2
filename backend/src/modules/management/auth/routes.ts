import { Router } from 'express';

import { validateRequest } from '../../../api/middlewares';

import { forgotPassword, login, logout, resetPassword } from './controllers/authController';
import {
  forgotPasswordBodySchema,
  loginBodySchema,
  resetPasswordBodySchema,
} from './schemas/authSchemas';

export const authRouter = Router();

authRouter.post('/login', validateRequest({ body: loginBodySchema }), login);
authRouter.post('/logout', logout);
authRouter.post(
  '/forgot-password',
  validateRequest({ body: forgotPasswordBodySchema }),
  forgotPassword,
);
authRouter.post(
  '/reset-password',
  validateRequest({ body: resetPasswordBodySchema }),
  resetPassword,
);
