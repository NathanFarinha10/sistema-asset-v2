import type { Permission, Prisma, Status, User, UserArea, UserPermission } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

export type UserWithRelations = User & {
  status: Status;
  permissions: (UserPermission & { permission: Permission })[];
  areas: UserArea[];
};

/** As áreas de que a pessoa faz parte hoje (período em aberto). */
const currentAreas = { where: { leftAt: null } } as const;

const userInclude = {
  status: true,
  permissions: { include: { permission: true } },
  areas: currentAreas,
} satisfies Prisma.UserInclude;

export type FindManyUsersParams = {
  skip: number;
  take: number;
  id?: string;
  name?: string;
  email?: string;
  statusName?: string;
};

export type FindManyUsersResult = {
  items: UserWithRelations[];
  total: number;
};

export type UpdateUserData = {
  name?: string;
  email?: string;
  phone?: string | null;
  statusId?: string;
};

export type UserDirectoryEntry = Pick<User, 'id' | 'name'>;

export const userRepository = {
  findByEmail(email: string): Promise<UserWithRelations | null> {
    return prisma.user.findUnique({
      where: { email },
      include: userInclude,
    });
  },

  findById(id: string): Promise<UserWithRelations | null> {
    return prisma.user.findUnique({
      where: { id },
      include: userInclude,
    });
  },

  findStatusByName(name: string): Promise<Status | null> {
    return prisma.status.findUnique({ where: { name } });
  },

  findPermissionsByIds(ids: string[]): Promise<Permission[]> {
    return prisma.permission.findMany({
      where: { id: { in: ids }, deletedAt: null },
    });
  },

  findPermissionById(id: string): Promise<Permission | null> {
    return prisma.permission.findFirst({ where: { id, deletedAt: null } });
  },

  createWithPermissions(params: {
    name: string;
    email: string;
    password: string;
    statusId: string;
    phone?: string | null;
    permissionIds: string[];
  }): Promise<UserWithRelations> {
    return prisma.$transaction(async (tx) =>
      tx.user.create({
        data: {
          name: params.name,
          email: params.email,
          password: params.password,
          statusId: params.statusId,
          phone: params.phone ?? null,
          permissions: {
            create: params.permissionIds.map((permissionId) => ({ permissionId })),
          },
        },
        include: userInclude,
      }),
    );
  },

  findUserPermissionAssignment(
    userId: string,
    permissionId: string,
  ): Promise<UserPermission | null> {
    return prisma.userPermission.findUnique({
      where: { userId_permissionId: { userId, permissionId } },
    });
  },

  async assignPermission(userId: string, permissionId: string): Promise<void> {
    await prisma.userPermission.create({ data: { userId, permissionId } });
  },

  async removePermission(userId: string, permissionId: string): Promise<void> {
    await prisma.userPermission.delete({
      where: { userId_permissionId: { userId, permissionId } },
    });
  },

  /** O vínculo em aberto da pessoa com a área, se houver. */
  findUserAreaAssignment(userId: string, areaSlug: string): Promise<UserArea | null> {
    return prisma.userArea.findFirst({ where: { userId, areaSlug, leftAt: null } });
  },

  /** Entrar na área abre um período novo (quem saiu e voltou tem dois). */
  async assignArea(userId: string, areaSlug: string, actorId?: string): Promise<void> {
    await prisma.userArea.create({ data: { userId, areaSlug, assignedBy: actorId ?? null } });
  },

  /** Sair da área fecha o período; a linha fica (pacote filas-de-atividades). */
  async removeArea(userId: string, areaSlug: string, actorId?: string): Promise<void> {
    await prisma.userArea.updateMany({
      where: { userId, areaSlug, leftAt: null },
      data: { leftAt: new Date(), leftBy: actorId ?? null },
    });
  },

  async findMany(params: FindManyUsersParams): Promise<FindManyUsersResult> {
    const where: Prisma.UserWhereInput = {};

    if (params.id !== undefined) {
      where.id = params.id;
    }

    if (params.name !== undefined) {
      where.name = { contains: params.name, mode: 'insensitive' };
    }

    if (params.email !== undefined) {
      where.email = { contains: params.email, mode: 'insensitive' };
    }

    if (params.statusName !== undefined) {
      where.status = { is: { name: params.statusName } };
    }

    const [items, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        skip: params.skip,
        take: params.take,
        orderBy: { createdAt: 'desc' },
        include: userInclude,
      }),
      prisma.user.count({ where }),
    ]);

    return { items, total };
  },

  findActiveDirectory(): Promise<UserDirectoryEntry[]> {
    return prisma.user.findMany({
      where: { status: { is: { name: 'ACTIVE' } } },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
  },

  updateUser(id: string, data: UpdateUserData): Promise<UserWithRelations> {
    return prisma.$transaction(async (tx) =>
      tx.user.update({
        where: { id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.email !== undefined ? { email: data.email } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.statusId !== undefined ? { statusId: data.statusId } : {}),
        },
        include: userInclude,
      }),
    );
  },
};

export type UserRepository = typeof userRepository;
