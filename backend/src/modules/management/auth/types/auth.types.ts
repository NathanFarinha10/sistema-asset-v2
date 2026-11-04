export type LoginInput = {
  email: string;
  password: string;
};

export type AuthenticatedUser = {
  id: string;
  name: string;
  email: string;
  status: string;
  phone: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  permissions: string[];
};

export type LoginResult = {
  token: string;
  expiresAt: Date;
  user: AuthenticatedUser;
};

export type RequestPasswordResetInput = {
  email: string;
};

export type RequestPasswordResetResult = {
  message: string;
};

export type ResetPasswordInput = {
  email: string;
  code: string;
  newPassword: string;
};

export type AuthClaims = {
  userId: string;
  email: string;
  permissions: string[];
};

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthClaims;
  }
}
