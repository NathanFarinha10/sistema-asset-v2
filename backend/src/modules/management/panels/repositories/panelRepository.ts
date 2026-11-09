import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

/** Os painéis e os cartões. O painel não se apaga: arquiva; os cartões são a configuração dele. */

const include = {
  cards: { orderBy: { position: 'asc' } },
  owner: { select: { id: true, name: true } },
} satisfies Prisma.DashboardPanelInclude;

export type PanelRow = Prisma.DashboardPanelGetPayload<{ include: typeof include }>;

/** Os meus (ativos) e os compartilhados pelos outros. */
export async function listFor(userId: string) {
  return prisma.dashboardPanel.findMany({
    where: {
      archivedAt: null,
      OR: [{ ownerId: userId }, { visibility: 'compartilhado' }],
    },
    include,
    orderBy: [{ updatedAt: 'desc' }],
  });
}

export async function find(id: string): Promise<PanelRow | null> {
  return prisma.dashboardPanel.findUnique({ where: { id }, include });
}

export async function create(data: {
  name: string;
  description: string | null;
  ownerId: string;
  copiedFromId?: string | null;
  cards?: { metricId: string; params: Record<string, unknown> }[];
}) {
  return prisma.dashboardPanel.create({
    data: {
      name: data.name,
      description: data.description,
      ownerId: data.ownerId,
      copiedFromId: data.copiedFromId ?? null,
      cards: {
        create: (data.cards ?? []).map((c, i) => ({
          metricId: c.metricId,
          params: c.params as Prisma.InputJsonValue,
          position: i,
        })),
      },
    },
  });
}

/** Salva o painel: nome, descrição, visibilidade e, se vierem, os cartões (a lista inteira). */
export async function update(
  id: string,
  patch: {
    name?: string;
    description?: string | null;
    visibility?: string;
    cards?: { metricId: string; params: Record<string, unknown> }[];
  },
) {
  return prisma.$transaction(async (tx) => {
    await tx.dashboardPanel.update({
      where: { id },
      data: {
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.visibility !== undefined ? { visibility: patch.visibility } : {}),
      },
    });
    if (patch.cards) {
      await tx.dashboardPanelCard.deleteMany({ where: { panelId: id } });
      await tx.dashboardPanelCard.createMany({
        data: patch.cards.map((c, i) => ({
          panelId: id,
          metricId: c.metricId,
          params: c.params as Prisma.InputJsonValue,
          position: i,
        })),
      });
    }
  });
}

export async function archive(id: string, now: Date) {
  return prisma.dashboardPanel.update({ where: { id }, data: { archivedAt: now } });
}
