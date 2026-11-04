import type { PasswordResetCode, Prisma, Status, User } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

export type UserWithStatus = User & { status: Status };

export const userRepository = {
  findByEmail(email: string): Promise<UserWithStatus | null> {
    return prisma.user.findUnique({
      where: { email },
      include: { status: true },
    });
  },

  findStatusByName(name: string): Promise<Status | null> {
    return prisma.status.findUnique({ where: { name } });
  },

  create(data: Prisma.UserUncheckedCreateInput): Promise<UserWithStatus> {
    return prisma.user.create({
      data,
      include: { status: true },
    });
  },

  updateLastLogin(id: string, date: Date): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { lastLoginAt: date },
    });
  },

  createPasswordResetCode(data: {
    userId: string;
    codeHash: string;
    expiresAt: Date;
  }): Promise<PasswordResetCode> {
    return prisma.passwordResetCode.create({ data });
  },

  findLatestActivePasswordResetCode(userId: string): Promise<PasswordResetCode | null> {
    return prisma.passwordResetCode.findFirst({
      where: { userId, usedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  },

  async applyPasswordReset(params: {
    userId: string;
    passwordHash: string;
    usedAt: Date;
  }): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: params.userId },
        data: { password: params.passwordHash },
      });
      await tx.passwordResetCode.updateMany({
        where: { userId: params.userId, usedAt: null },
        data: { usedAt: params.usedAt },
      });
    });
  },

  async listPermissionNames(userId: string): Promise<string[]> {
    const records = await prisma.userPermission.findMany({
      where: { userId, permission: { deletedAt: null } },
      include: { permission: { select: { name: true } } },
    });

    return records.map((record) => record.permission.name);
  },
};

export type UserRepository = typeof userRepository;
