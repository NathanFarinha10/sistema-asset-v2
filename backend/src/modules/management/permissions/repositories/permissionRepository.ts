import type { Permission, Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

export const permissionRepository = {
  findAll(): Promise<Permission[]> {
    return prisma.permission.findMany({
      where: { deletedAt: null },
      orderBy: { name: 'asc' },
    });
  },

  findById(id: string): Promise<Permission | null> {
    return prisma.permission.findFirst({ where: { id, deletedAt: null } });
  },

  findByName(name: string): Promise<Permission | null> {
    return prisma.permission.findFirst({ where: { name, deletedAt: null } });
  },

  create(data: Prisma.PermissionCreateInput): Promise<Permission> {
    return prisma.permission.create({ data });
  },

  update(id: string, data: Prisma.PermissionUpdateInput): Promise<Permission> {
    return prisma.permission.update({ where: { id }, data });
  },

  softDelete(id: string, deletedAt: Date): Promise<Permission> {
    return prisma.permission.update({ where: { id }, data: { deletedAt } });
  },
};

export type PermissionRepository = typeof permissionRepository;
