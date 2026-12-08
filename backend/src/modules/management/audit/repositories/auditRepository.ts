import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

/**
 * A leitura da trilha. A gravação é de `@shared/database/auditLog`; a trilha é só de
 * acréscimo, e este repositório não tem alteração nem exclusão.
 */

export interface AuditFilters {
  userId?: string;
  kind?: string;
  outcome?: string;
  area?: string;
  entity?: string;
  /** AAAA-MM-DD, no dia de São Paulo. */
  from?: string;
  to?: string;
  search?: string;
}

// O Brasil não tem horário de verão desde 2019: o dia de São Paulo é UTC−3 o ano todo.
const startOfDay = (day: string) => new Date(`${day}T00:00:00.000-03:00`);
const endOfDay = (day: string) => new Date(`${day}T23:59:59.999-03:00`);

function whereOf(filters: AuditFilters): Prisma.AuditEventWhereInput {
  const and: Prisma.AuditEventWhereInput[] = [];
  if (filters.userId) and.push({ userId: filters.userId });
  if (filters.kind) and.push({ kind: filters.kind });
  if (filters.outcome) and.push({ outcome: filters.outcome });
  if (filters.area) and.push({ area: filters.area });
  if (filters.entity) and.push({ entity: filters.entity });
  if (filters.from || filters.to) {
    and.push({
      occurredAt: {
        ...(filters.from ? { gte: startOfDay(filters.from) } : {}),
        ...(filters.to ? { lte: endOfDay(filters.to) } : {}),
      },
    });
  }
  if (filters.search) {
    const contains = { contains: filters.search, mode: 'insensitive' as const };
    and.push({
      OR: [
        { summary: contains },
        { action: contains },
        { actorEmail: contains },
        { entityId: contains },
      ],
    });
  }
  return and.length > 0 ? { AND: and } : {};
}

export async function listEvents(filters: AuditFilters, skip: number, take: number) {
  const where = whereOf(filters);
  const [rows, total] = await Promise.all([
    prisma.auditEvent.findMany({
      where,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
    }),
    prisma.auditEvent.count({ where }),
  ]);
  return { rows, total };
}

/** Quem e quais módulos aparecem na trilha, para os filtros da tela. */
export async function distinctOptions() {
  const [users, areas] = await Promise.all([
    prisma.auditEvent.findMany({
      where: { userId: { not: null } },
      distinct: ['userId'],
      select: { userId: true, actorEmail: true },
    }),
    prisma.auditEvent.findMany({
      where: { area: { not: null } },
      distinct: ['area'],
      select: { area: true },
    }),
  ]);
  return { users, areas };
}

export async function userNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((r) => [r.id, r.name]));
}
