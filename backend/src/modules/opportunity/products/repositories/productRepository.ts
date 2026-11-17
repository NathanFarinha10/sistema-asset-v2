import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

/** As simulações de viabilidade e as versões. Salvar acrescenta versão; nada se sobrescreve. */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

const versionSelect = {
  number: true,
  methodology: true,
  summary: true,
  note: true,
  recordedBy: true,
  recordedAt: true,
} as const;

export async function listSimulations(archived: boolean) {
  return prisma.productSimulation.findMany({
    where: { archivedAt: archived ? { not: null } : null },
    orderBy: { createdAt: 'desc' },
    include: { versions: { orderBy: { number: 'desc' }, take: 1, select: versionSelect } },
  });
}

export async function findSimulation(id: string) {
  return prisma.productSimulation.findUnique({
    where: { id },
    include: { versions: { orderBy: { number: 'desc' }, select: versionSelect } },
  });
}

export async function findVersion(simulationId: string, number: number) {
  return prisma.productSimulationVersion.findUnique({
    where: { simulationId_number: { simulationId, number } },
  });
}

export async function createSimulation(data: {
  name: string;
  fundType: string;
  createdBy: string | null;
  createdAt?: Date;
  legacyId?: string;
  legacyAuthor?: string;
  version: {
    methodology: string;
    assumptions: unknown;
    summary: unknown;
    note: string | null;
    recordedBy: string | null;
    recordedAt?: Date;
  };
}) {
  const row = await prisma.productSimulation.create({
    data: {
      name: data.name,
      fundType: data.fundType,
      createdBy: data.createdBy,
      ...(data.createdAt ? { createdAt: data.createdAt } : {}),
      legacyId: data.legacyId ?? null,
      legacyAuthor: data.legacyAuthor ?? null,
      versions: {
        create: {
          number: 1,
          methodology: data.version.methodology,
          assumptions: toJson(data.version.assumptions),
          summary: toJson(data.version.summary),
          note: data.version.note,
          recordedBy: data.version.recordedBy,
          ...(data.version.recordedAt ? { recordedAt: data.version.recordedAt } : {}),
        },
      },
    },
    select: { id: true },
  });
  return row.id;
}

/** A versão seguinte, numa transação: o número é o último mais um. */
export async function addVersion(
  simulationId: string,
  data: {
    methodology: string;
    assumptions: unknown;
    summary: unknown;
    note: string | null;
    recordedBy: string | null;
  },
) {
  return prisma.$transaction(async (tx) => {
    const last = await tx.productSimulationVersion.findFirst({
      where: { simulationId },
      orderBy: { number: 'desc' },
      select: { number: true },
    });
    const number = (last?.number ?? 0) + 1;
    await tx.productSimulationVersion.create({
      data: {
        simulationId,
        number,
        methodology: data.methodology,
        assumptions: toJson(data.assumptions),
        summary: toJson(data.summary),
        note: data.note,
        recordedBy: data.recordedBy,
      },
    });
    return number;
  });
}

export async function setArchived(id: string, archived: boolean, by: string | null, now: Date) {
  await prisma.productSimulation.update({
    where: { id },
    data: archived ? { archivedAt: now, archivedBy: by } : { archivedAt: null, archivedBy: null },
  });
}

export async function findByLegacyId(legacyId: string) {
  return prisma.productSimulation.findUnique({ where: { legacyId }, select: { id: true } });
}

export async function userNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(users.map((u) => [u.id, u.name]));
}
