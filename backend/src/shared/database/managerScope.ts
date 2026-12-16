import type { Prisma } from '@prisma/client';

import { buildManagerScope, type ManagerScope } from '@shared/domain/managerScope';

import { prisma } from './prisma';

/**
 * Lê do banco a que gestoras a pessoa pertence hoje: a participação em aberto numa unidade do
 * tipo `gestora`, e o CNPJ vigente dessa unidade. O papel de administração e o acesso explícito
 * "todas as gestoras" (`users.scope_all`) dispensam a leitura das participações.
 */
export async function resolveManagerScope(
  userId: string,
  permissions: readonly string[],
): Promise<ManagerScope> {
  const byRole = buildManagerScope({ userId, permissions, scopeAll: false, managerCnpjs: [] });
  if (byRole.all) return byRole;

  const [user, memberships] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { scopeAll: true } }),
    prisma.orgMembership.findMany({
      where: { userId, endedOn: null, unit: { kind: 'gestora' } },
      select: {
        unit: {
          select: {
            versions: {
              where: { knownTo: null, validTo: null },
              select: { cnpj: true },
              take: 1,
            },
          },
        },
      },
    }),
  ]);

  return buildManagerScope({
    userId,
    permissions,
    scopeAll: user?.scopeAll ?? false,
    managerCnpjs: memberships.flatMap((membership) =>
      membership.unit.versions.flatMap((version) => (version.cnpj ? [version.cnpj] : [])),
    ),
  });
}

/** O escopo de outra pessoa (quem recebe uma tarefa delegada), com os papéis lidos do cadastro. */
export async function resolveManagerScopeOfUser(userId: string): Promise<ManagerScope> {
  const rows = await prisma.userPermission.findMany({
    where: { userId },
    select: { permission: { select: { name: true } } },
  });
  return resolveManagerScope(
    userId,
    rows.map((row) => row.permission.name),
  );
}

/**
 * O filtro dos fundos que o escopo alcança: a gestora vigente do fundo está entre as da pessoa.
 * `undefined` quando o escopo é "todas" (nada a filtrar).
 */
export function fundScopeWhere(scope: ManagerScope): Prisma.FundWhereInput | undefined {
  if (scope.all) return undefined;
  return {
    versions: {
      some: { knownTo: null, validTo: null, managerCnpj: { in: [...scope.managerCnpjs] } },
    },
  };
}

/** Os fundos que o escopo alcança; nulo quando é "todas" (nada a filtrar). */
export async function fundIdsInScope(scope: ManagerScope): Promise<Set<string> | null> {
  const where = fundScopeWhere(scope);
  if (!where) return null;
  const rows = await prisma.fund.findMany({ where, select: { id: true } });
  return new Set(rows.map((row) => row.id));
}

/** A gestora (CNPJ) vigente de um fundo, ou nulo quando a ficha não a informa. */
export async function managerCnpjOfFund(fundId: string | null): Promise<string | null> {
  if (!fundId) return null;
  const version = await prisma.fundVersion.findFirst({
    where: { fundId, knownTo: null, validTo: null },
    select: { managerCnpj: true },
  });
  return version?.managerCnpj ?? null;
}
