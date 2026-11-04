import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EmailService } from '@shared/email';
import { AppError } from '@shared/errors';
import { comparePassword, hashPassword } from '@shared/utils/password';
import { verifyAuthToken } from '@shared/utils/jwt';

import { createAuthService } from '../../services/authService';
import type { UserRepository, UserWithStatus } from '../../repositories/userRepository';

type StatusRecord = { id: string; name: string };

type ResetCodeRecord = {
  id: string;
  userId: string;
  codeHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
};

const buildUser = (overrides: Partial<UserWithStatus> = {}): UserWithStatus => {
  const status: StatusRecord = { id: 'status-active', name: 'ACTIVE' };

  return {
    id: 'user-1',
    name: 'Maria Silva',
    email: 'maria.silva@empresa.com',
    password: 'hash',
    statusId: status.id,
    lastLoginAt: null,
    createdAt: new Date('2026-05-18T10:00:00.000Z'),
    updatedAt: new Date('2026-05-18T10:00:00.000Z'),
    status: { ...status, createdAt: new Date(), updatedAt: new Date(), deletedAt: null },
    ...overrides,
  } as UserWithStatus;
};

const createRepositoryMock = (initialUsers: UserWithStatus[] = []) => {
  const users = [...initialUsers];
  const codes: ResetCodeRecord[] = [];
  const statuses: StatusRecord[] = [
    { id: 'status-active', name: 'ACTIVE' },
    { id: 'status-blocked', name: 'BLOCKED' },
  ];

  const repository: UserRepository = {
    async findByEmail(email) {
      return users.find((user) => user.email === email) ?? null;
    },
    async findStatusByName(name) {
      const status = statuses.find((item) => item.name === name);
      return status ? ({ ...status, createdAt: new Date(), updatedAt: new Date() } as never) : null;
    },
    async create(data) {
      const status = statuses.find((item) => item.id === data.statusId);
      const user = buildUser({
        id: `user-${users.length + 1}`,
        name: data.name,
        email: data.email,
        password: data.password,
        statusId: data.statusId,
        status: {
          id: status?.id ?? 'status-active',
          name: status?.name ?? 'ACTIVE',
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      });
      users.push(user);
      return user;
    },
    async updateLastLogin(id, date) {
      const user = users.find((item) => item.id === id);
      if (user) {
        user.lastLoginAt = date;
      }
      return user as never;
    },
    async createPasswordResetCode(data) {
      const record: ResetCodeRecord = {
        id: `code-${codes.length + 1}`,
        userId: data.userId,
        codeHash: data.codeHash,
        expiresAt: data.expiresAt,
        usedAt: null,
        createdAt: new Date(),
      };
      codes.push(record);
      return record as never;
    },
    async findLatestActivePasswordResetCode(userId) {
      const found = [...codes]
        .reverse()
        .find((code) => code.userId === userId && code.usedAt === null);
      return (found ?? null) as never;
    },
    async applyPasswordReset(params) {
      const user = users.find((item) => item.id === params.userId);
      if (!user) {
        throw new Error('User not found in mock');
      }
      const previousPassword = user.password;
      user.password = params.passwordHash;
      try {
        for (const code of codes) {
          if (code.userId === params.userId && code.usedAt === null) {
            code.usedAt = params.usedAt;
          }
        }
      } catch (error) {
        user.password = previousPassword;
        throw error;
      }
    },
    async listPermissionNames() {
      return [];
    },
  };

  return { repository, users, codes };
};

const createEmailServiceMock = (): EmailService & {
  sendPasswordResetCodeEmail: ReturnType<typeof vi.fn>;
  sendWelcomeEmail: ReturnType<typeof vi.fn>;
} => ({
  sendPasswordResetCodeEmail: vi.fn(async () => {}),
  sendWelcomeEmail: vi.fn(async () => {}),
});

describe('authService', () => {
  let mock: ReturnType<typeof createRepositoryMock>;

  beforeEach(() => {
    mock = createRepositoryMock();
  });

  describe('login', () => {
    it('autentica usuário ativo e retorna token válido', async () => {
      const passwordHash = await hashPassword('senhaSegura123');
      const user = buildUser({ password: passwordHash });
      const service = createAuthService(createRepositoryMock([user]).repository);

      const result = await service.login({
        email: 'maria.silva@empresa.com',
        password: 'senhaSegura123',
      });

      expect(result.token).toBeTypeOf('string');
      expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
      expect(verifyAuthToken(result.token).sub).toBe(user.id);
      expect(result.user.lastLoginAt).toBeInstanceOf(Date);
    });

    it('retorna AppError 401 quando o e-mail não existe', async () => {
      const service = createAuthService(mock.repository);

      await expect(
        service.login({ email: 'inexistente@empresa.com', password: 'x' }),
      ).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
    });

    it('retorna AppError 401 quando a senha está incorreta', async () => {
      const passwordHash = await hashPassword('senhaCerta123');
      const user = buildUser({ password: passwordHash });
      const service = createAuthService(createRepositoryMock([user]).repository);

      await expect(
        service.login({ email: 'maria.silva@empresa.com', password: 'senhaErrada' }),
      ).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
    });

    it('retorna AppError 403 quando o usuário não está ativo', async () => {
      const passwordHash = await hashPassword('senhaSegura123');
      const user = buildUser({
        password: passwordHash,
        status: {
          id: 'status-blocked',
          name: 'BLOCKED',
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      });
      const service = createAuthService(createRepositoryMock([user]).repository);

      await expect(
        service.login({ email: 'maria.silva@empresa.com', password: 'senhaSegura123' }),
      ).rejects.toBeInstanceOf(AppError);
      await expect(
        service.login({ email: 'maria.silva@empresa.com', password: 'senhaSegura123' }),
      ).rejects.toMatchObject({ statusCode: 403, code: 'USER_NOT_ACTIVE' });
    });
  });

  describe('requestPasswordReset', () => {
    it('gera código com hash, persiste e envia e-mail para usuário ativo', async () => {
      const user = buildUser();
      const repoMock = createRepositoryMock([user]);
      const emailMock = createEmailServiceMock();
      const service = createAuthService(repoMock.repository, emailMock);

      const result = await service.requestPasswordReset({ email: 'maria.silva@empresa.com' });

      expect(result.message).toEqual(expect.any(String));
      expect(repoMock.codes).toHaveLength(1);
      expect(repoMock.codes[0].codeHash).not.toBe('');
      expect(repoMock.codes[0].expiresAt.getTime()).toBeGreaterThan(Date.now());
      expect(emailMock.sendPasswordResetCodeEmail).toHaveBeenCalledTimes(1);

      const [to, code] = emailMock.sendPasswordResetCodeEmail.mock.calls[0];
      expect(to).toBe('maria.silva@empresa.com');
      expect(code).toMatch(/^\d{6}$/);
      expect(repoMock.codes[0].codeHash).not.toBe(code);
      await expect(comparePassword(code, repoMock.codes[0].codeHash)).resolves.toBe(true);
    });

    it('retorna mensagem genérica sem enviar e-mail quando o e-mail não existe', async () => {
      const emailMock = createEmailServiceMock();
      const service = createAuthService(mock.repository, emailMock);

      const result = await service.requestPasswordReset({ email: 'ninguem@empresa.com' });

      expect(result.message).toEqual(expect.any(String));
      expect(mock.codes).toHaveLength(0);
      expect(emailMock.sendPasswordResetCodeEmail).not.toHaveBeenCalled();
    });

    it('não envia e-mail quando o usuário não está ativo', async () => {
      const user = buildUser({
        status: {
          id: 'status-blocked',
          name: 'BLOCKED',
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      });
      const repoMock = createRepositoryMock([user]);
      const emailMock = createEmailServiceMock();
      const service = createAuthService(repoMock.repository, emailMock);

      await service.requestPasswordReset({ email: 'maria.silva@empresa.com' });

      expect(repoMock.codes).toHaveLength(0);
      expect(emailMock.sendPasswordResetCodeEmail).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    const setupValidCode = async () => {
      const user = buildUser();
      const repoMock = createRepositoryMock([user]);
      const emailMock = createEmailServiceMock();
      const service = createAuthService(repoMock.repository, emailMock);

      await service.requestPasswordReset({ email: 'maria.silva@empresa.com' });
      const code = emailMock.sendPasswordResetCodeEmail.mock.calls[0][1] as string;

      return { service, repoMock, code, user };
    };

    it('redefine a senha com código válido e invalida o código', async () => {
      const { service, repoMock, code } = await setupValidCode();

      await service.resetPassword({
        email: 'maria.silva@empresa.com',
        code,
        newPassword: 'novaSenhaSegura123',
      });

      expect(repoMock.users[0].password).not.toBe('hash');
      await expect(comparePassword('novaSenhaSegura123', repoMock.users[0].password)).resolves.toBe(
        true,
      );
      expect(repoMock.codes[0].usedAt).toBeInstanceOf(Date);
    });

    it('rejeita código incorreto com AppError INVALID_RESET_CODE', async () => {
      const { service } = await setupValidCode();

      await expect(
        service.resetPassword({
          email: 'maria.silva@empresa.com',
          code: '000000',
          newPassword: 'novaSenhaSegura123',
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_RESET_CODE' });
    });

    it('rejeita código expirado com AppError RESET_CODE_EXPIRED', async () => {
      const user = buildUser();
      const repoMock = createRepositoryMock([user]);
      const service = createAuthService(repoMock.repository, createEmailServiceMock());
      const codeHash = await hashPassword('123456');
      await repoMock.repository.createPasswordResetCode({
        userId: user.id,
        codeHash,
        expiresAt: new Date(Date.now() - 60_000),
      });

      await expect(
        service.resetPassword({
          email: 'maria.silva@empresa.com',
          code: '123456',
          newPassword: 'novaSenhaSegura123',
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'RESET_CODE_EXPIRED' });
    });

    it('rejeita reutilização de um código já usado', async () => {
      const { service, code } = await setupValidCode();

      await service.resetPassword({
        email: 'maria.silva@empresa.com',
        code,
        newPassword: 'novaSenhaSegura123',
      });

      await expect(
        service.resetPassword({
          email: 'maria.silva@empresa.com',
          code,
          newPassword: 'outraSenhaSegura123',
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_RESET_CODE' });
    });

    it('faz rollback da senha se a invalidação dos códigos falhar', async () => {
      const { service, repoMock, code } = await setupValidCode();
      const originalPassword = repoMock.users[0].password;

      repoMock.repository.applyPasswordReset = async () => {
        throw new Error('falha simulada na transação');
      };

      await expect(
        service.resetPassword({
          email: 'maria.silva@empresa.com',
          code,
          newPassword: 'novaSenhaSegura123',
        }),
      ).rejects.toThrow('falha simulada na transação');

      expect(repoMock.users[0].password).toBe(originalPassword);
      expect(repoMock.codes[0].usedAt).toBeNull();
    });

    it('rejeita quando o e-mail não existe com AppError INVALID_RESET_CODE', async () => {
      const service = createAuthService(mock.repository, createEmailServiceMock());

      await expect(
        service.resetPassword({
          email: 'ninguem@empresa.com',
          code: '123456',
          newPassword: 'novaSenhaSegura123',
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_RESET_CODE' });
    });
  });
});
