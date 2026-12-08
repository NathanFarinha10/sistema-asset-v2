import { prisma } from '@shared/database/prisma';

/**
 * A persistência dos ajustes de acesso. Só guarda o que difere do padrão do código; "restaurar"
 * apaga a linha. Os ajustes de papel e de página não têm chave estrangeira: papel e capacidade
 * são nomes do código, e a página, o id do `navegacao.json`.
 */

export const loadRoleCapabilities = () =>
  prisma.accessRoleCapability.findMany({
    select: { role: true, capability: true, granted: true },
  });

export const loadUserCapabilities = () =>
  prisma.accessUserCapability.findMany({
    select: { userId: true, capability: true, granted: true },
  });

export const listRolePages = () =>
  prisma.accessRolePage.findMany({
    select: { role: true, pageId: true, visible: true },
    orderBy: [{ role: 'asc' }, { pageId: 'asc' }],
  });

export const listRolePagesOf = (role: string) =>
  prisma.accessRolePage.findMany({
    where: { role },
    select: { pageId: true, visible: true },
  });

/** `granted` nulo apaga o ajuste (volta ao padrão). */
export async function setRoleCapability(
  role: string,
  capability: string,
  granted: boolean | null,
  by: string | null,
) {
  if (granted === null) {
    await prisma.accessRoleCapability.deleteMany({ where: { role, capability } });
    return;
  }
  await prisma.accessRoleCapability.upsert({
    where: { role_capability: { role, capability } },
    create: { role, capability, granted, updatedBy: by },
    update: { granted, updatedBy: by },
  });
}

export async function setRolePage(
  role: string,
  pageId: string,
  visible: boolean | null,
  by: string | null,
) {
  if (visible === null) {
    await prisma.accessRolePage.deleteMany({ where: { role, pageId } });
    return;
  }
  await prisma.accessRolePage.upsert({
    where: { role_pageId: { role, pageId } },
    create: { role, pageId, visible, updatedBy: by },
    update: { visible, updatedBy: by },
  });
}

/** Restaura o papel inteiro: apaga os ajustes de capacidade e de página dele. */
export async function resetRole(role: string) {
  await prisma.$transaction([
    prisma.accessRoleCapability.deleteMany({ where: { role } }),
    prisma.accessRolePage.deleteMany({ where: { role } }),
  ]);
}

export const findPerson = (id: string) =>
  prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      permissions: { select: { permission: { select: { name: true } } } },
    },
  });

export const listUserExceptions = (userId: string) =>
  prisma.accessUserCapability.findMany({
    where: { userId },
    select: {
      capability: true,
      granted: true,
      reason: true,
      createdBy: true,
      updatedAt: true,
    },
  });

export const upsertUserException = (
  userId: string,
  capability: string,
  granted: boolean,
  reason: string,
  by: string | null,
) =>
  prisma.accessUserCapability.upsert({
    where: { userId_capability: { userId, capability } },
    create: { userId, capability, granted, reason, createdBy: by },
    update: { granted, reason, createdBy: by },
  });

export const deleteUserException = (userId: string, capability: string) =>
  prisma.accessUserCapability.deleteMany({ where: { userId, capability } });

export async function userNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((row) => [row.id, row.name]));
}
