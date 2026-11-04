import { randomInt } from 'node:crypto';

import { emailService as defaultEmailService, type EmailService } from '@shared/email';
import { AppError } from '@shared/errors';
import { comparePassword, hashPassword } from '@shared/utils/password';
import { signAuthToken } from '@shared/utils/jwt';

import {
  userRepository as defaultUserRepository,
  type UserRepository,
  type UserWithStatus,
} from '../repositories/userRepository';
import type {
  AuthenticatedUser,
  LoginInput,
  LoginResult,
  RequestPasswordResetInput,
  RequestPasswordResetResult,
  ResetPasswordInput,
} from '../types/auth.types';

const ACTIVE_STATUS = 'ACTIVE';
const RESET_CODE_TTL_MINUTES = 15;
const GENERIC_RESET_REQUEST_MESSAGE =
  'Se o e-mail informado existir, enviaremos um código de redefinição.';

const generateResetCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0');

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

const toAuthenticatedUser = (
  user: UserWithStatus,
  permissions: string[] = [],
): AuthenticatedUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  status: user.status.name,
  phone: user.phone,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  permissions,
});

export const createAuthService = (
  userRepository: UserRepository = defaultUserRepository,
  emailService: EmailService = defaultEmailService,
) => {
  const login = async (input: LoginInput): Promise<LoginResult> => {
    const email = normalizeEmail(input.email);

    const user = await userRepository.findByEmail(email);

    if (!user) {
      throw new AppError('E-mail ou senha inválidos', 401, {
        code: 'INVALID_CREDENTIALS',
      });
    }

    const passwordMatches = await comparePassword(input.password, user.password);

    if (!passwordMatches) {
      throw new AppError('E-mail ou senha inválidos', 401, {
        code: 'INVALID_CREDENTIALS',
      });
    }

    if (user.status.name !== ACTIVE_STATUS) {
      throw new AppError('Usuário não está ativo', 403, {
        code: 'USER_NOT_ACTIVE',
      });
    }

    const loggedInAt = new Date();
    await userRepository.updateLastLogin(user.id, loggedInAt);

    const permissions = await userRepository.listPermissionNames(user.id);

    const { token, expiresAt } = signAuthToken({
      sub: user.id,
      email: user.email,
      permissions,
    });

    return {
      token,
      expiresAt,
      user: toAuthenticatedUser({ ...user, lastLoginAt: loggedInAt }, permissions),
    };
  };

  const requestPasswordReset = async (
    input: RequestPasswordResetInput,
  ): Promise<RequestPasswordResetResult> => {
    const email = normalizeEmail(input.email);

    const user = await userRepository.findByEmail(email);

    if (!user || user.status.name !== ACTIVE_STATUS) {
      return { message: GENERIC_RESET_REQUEST_MESSAGE };
    }

    const code = generateResetCode();
    const codeHash = await hashPassword(code);
    const expiresAt = new Date(Date.now() + RESET_CODE_TTL_MINUTES * 60_000);

    await userRepository.createPasswordResetCode({ userId: user.id, codeHash, expiresAt });
    await emailService.sendPasswordResetCodeEmail(user.email, code);

    return { message: GENERIC_RESET_REQUEST_MESSAGE };
  };

  const resetPassword = async (input: ResetPasswordInput): Promise<void> => {
    const email = normalizeEmail(input.email);

    const invalidCodeError = new AppError('Código inválido ou expirado', 400, {
      code: 'INVALID_RESET_CODE',
    });

    const user = await userRepository.findByEmail(email);

    if (!user) {
      throw invalidCodeError;
    }

    const resetCode = await userRepository.findLatestActivePasswordResetCode(user.id);

    if (!resetCode || resetCode.usedAt !== null) {
      throw invalidCodeError;
    }

    if (resetCode.expiresAt.getTime() <= Date.now()) {
      throw new AppError('Código inválido ou expirado', 400, {
        code: 'RESET_CODE_EXPIRED',
      });
    }

    const codeMatches = await comparePassword(input.code, resetCode.codeHash);

    if (!codeMatches) {
      throw invalidCodeError;
    }

    const passwordHash = await hashPassword(input.newPassword);

    await userRepository.applyPasswordReset({
      userId: user.id,
      passwordHash,
      usedAt: new Date(),
    });
  };

  return { login, requestPasswordReset, resetPassword };
};

export const authService = createAuthService();
export type AuthService = ReturnType<typeof createAuthService>;
