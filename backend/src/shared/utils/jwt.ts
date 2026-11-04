import jwt from 'jsonwebtoken';

import { env } from '@shared/config/env';
import { AppError } from '@shared/errors';

export type AuthTokenPayload = {
  sub: string;
  email: string;
  permissions: string[];
};

const signOptions: jwt.SignOptions = {
  expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
};

export type SignedAuthToken = {
  token: string;
  expiresAt: Date;
};

export const signAuthToken = (payload: AuthTokenPayload): SignedAuthToken => {
  const token = jwt.sign(payload, env.jwtSecret, signOptions);
  const decoded = jwt.decode(token);

  const expiresAt =
    decoded && typeof decoded === 'object' && typeof decoded.exp === 'number'
      ? new Date(decoded.exp * 1000)
      : new Date();

  return { token, expiresAt };
};

export const verifyAuthToken = (token: string): AuthTokenPayload => {
  try {
    const decoded = jwt.verify(token, env.jwtSecret);

    if (typeof decoded === 'string' || typeof decoded.sub !== 'string') {
      throw new AppError('Token inválido', 401, { code: 'INVALID_TOKEN' });
    }

    const permissions = Array.isArray(decoded.permissions)
      ? decoded.permissions.filter((value): value is string => typeof value === 'string')
      : [];

    return {
      sub: decoded.sub,
      email: typeof decoded.email === 'string' ? decoded.email : '',
      permissions,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    if (error instanceof jwt.TokenExpiredError) {
      throw new AppError('Token expirado', 401, { code: 'TOKEN_EXPIRED' });
    }

    throw new AppError('Token inválido', 401, { code: 'INVALID_TOKEN' });
  }
};
