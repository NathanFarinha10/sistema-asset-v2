import { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

/**
 * A ata do comitê. O rascunho se edita (itens e votos são substituídos por inteiro); a ata
 * fechada não muda; corrigir abre uma versão nova que, ao fechar, deixa a anterior como
 * `substituida`. Nada se apaga.
 */

const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

const minuteInclude = {
  items: {
    orderBy: { sortOrder: 'asc' },
    include: { operation: { select: { id: true, status: true } } },
  },
  votes: { include: { user: { select: { id: true, name: true } } }, orderBy: { role: 'asc' } },
  supersedes: { select: { id: true, version: true } },
  supersededBy: { select: { id: true, version: true, status: true } },
} satisfies Prisma.CommitteeMinuteInclude;

export type MinuteRow = Prisma.CommitteeMinuteGetPayload<{ include: typeof minuteInclude }>;

export async function listMinutes(filter: {
  fundId?: string;
  /** Os fundos que o escopo alcança (nulo ou ausente: todos). */
  fundIds?: string[];
  status?: string;
}) {
  return prisma.committeeMinute.findMany({
    where: {
      ...(filter.fundId ? { fundId: filter.fundId } : {}),
      ...(!filter.fundId && filter.fundIds ? { fundId: { in: filter.fundIds } } : {}),
      ...(filter.status ? { status: filter.status } : {}),
    },
    include: minuteInclude,
    orderBy: [{ meetingDate: 'desc' }, { version: 'desc' }],
    take: 500,
  });
}

export async function findMinute(id: string): Promise<MinuteRow | null> {
  return prisma.committeeMinute.findUnique({ where: { id }, include: minuteInclude });
}

export async function createMinute(data: {
  fundId: string;
  meetingDate: string;
  title: string;
  agenda: string | null;
  esg: Prisma.InputJsonValue;
  createdBy: string | null;
}) {
  return prisma.committeeMinute.create({
    data: { ...data, meetingDate: day(data.meetingDate), status: 'rascunho' },
  });
}

export interface DraftPatch {
  title?: string;
  meetingDate?: string;
  agenda?: string | null;
  conditions?: string | null;
  notes?: string | null;
  esg?: Prisma.InputJsonValue;
  items?: {
    side: string;
    instrumentId: string | null;
    assetLabel: string;
    maxAmount: number;
    notes: string | null;
  }[];
  votes?: { userId: string; role: string; vote: string; note: string | null }[];
}

/** Edita o rascunho; itens e votos, quando vêm, substituem a lista inteira. */
export async function updateDraft(id: string, patch: DraftPatch) {
  return prisma.$transaction(async (tx) => {
    const fresh = await tx.committeeMinute.findUnique({ where: { id }, select: { status: true } });
    if (fresh?.status !== 'rascunho') return { conflict: true as const };
    await tx.committeeMinute.update({
      where: { id },
      data: {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.meetingDate !== undefined ? { meetingDate: day(patch.meetingDate) } : {}),
        ...(patch.agenda !== undefined ? { agenda: patch.agenda } : {}),
        ...(patch.conditions !== undefined ? { conditions: patch.conditions } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
        ...(patch.esg !== undefined ? { esg: patch.esg } : {}),
      },
    });
    if (patch.items) {
      await tx.committeeItem.deleteMany({ where: { minuteId: id } });
      await tx.committeeItem.createMany({
        data: patch.items.map((item, i) => ({ ...item, minuteId: id, sortOrder: i })),
      });
    }
    if (patch.votes) {
      await tx.committeeVote.deleteMany({ where: { minuteId: id } });
      await tx.committeeVote.createMany({
        data: patch.votes.map((vote) => ({ ...vote, minuteId: id })),
      });
    }
    return { conflict: false as const };
  });
}

/**
 * Fecha a ata: decisão, impacto congelado e, se ela corrige outra, a anterior passa a
 * `substituida`. Relida dentro da transação para recusar quem fechou antes.
 */
export async function closeMinute(params: {
  id: string;
  decision: string;
  impact: Prisma.InputJsonValue | null;
  engineVersion: string | null;
  closedBy: string | null;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    const fresh = await tx.committeeMinute.findUnique({
      where: { id: params.id },
      select: { status: true, supersedesId: true },
    });
    if (fresh?.status !== 'rascunho') return { conflict: true as const };
    await tx.committeeMinute.update({
      where: { id: params.id },
      data: {
        status: 'fechada',
        decision: params.decision,
        impact: params.impact ?? Prisma.JsonNull,
        engineVersion: params.engineVersion,
        closedBy: params.closedBy,
        closedAt: params.now,
      },
    });
    if (fresh.supersedesId) {
      await tx.committeeMinute.update({
        where: { id: fresh.supersedesId },
        data: { status: 'substituida' },
      });
    }
    return { conflict: false as const };
  });
}

/** A versão nova (rascunho) de uma ata fechada, com o conteúdo dela copiado. */
export async function createCorrection(source: MinuteRow, createdBy: string | null) {
  return prisma.committeeMinute.create({
    data: {
      fundId: source.fundId,
      meetingDate: source.meetingDate,
      title: source.title,
      agenda: source.agenda,
      conditions: source.conditions,
      notes: source.notes,
      esg: source.esg ?? Prisma.JsonNull,
      status: 'rascunho',
      version: source.version + 1,
      supersedesId: source.id,
      createdBy,
      items: {
        create: source.items.map((item) => ({
          side: item.side,
          instrumentId: item.instrumentId,
          assetLabel: item.assetLabel,
          maxAmount: item.maxAmount,
          notes: item.notes,
          sortOrder: item.sortOrder,
        })),
      },
      votes: {
        create: source.votes.map((vote) => ({
          userId: vote.userId,
          role: vote.role,
          vote: vote.vote,
          note: vote.note,
        })),
      },
    },
  });
}

/** Um item da ata, com a ata e a operação que o consumiu. */
export async function findItem(id: string) {
  return prisma.committeeItem.findUnique({
    where: { id },
    include: {
      minute: {
        select: {
          id: true,
          fundId: true,
          status: true,
          decision: true,
          legacy: true,
          meetingDate: true,
          title: true,
          version: true,
        },
      },
      operation: { select: { id: true } },
    },
  });
}

/** Os itens livres de atas fechadas e aprovadas do fundo (para a aprovação escolher). */
export async function availableItems(fundId: string, side: string) {
  return prisma.committeeItem.findMany({
    where: {
      side,
      operation: null,
      minute: {
        fundId,
        status: 'fechada',
        legacy: false,
        decision: { in: ['aprovado', 'aprovado_ressalvas'] },
      },
    },
    include: { minute: { select: { id: true, title: true, meetingDate: true, version: true } } },
    orderBy: { minute: { meetingDate: 'desc' } },
  });
}

/** As pessoas que podem votar: os usuários ativos com algum dos papéis de voto. */
export async function voters(roles: readonly string[]) {
  return prisma.user.findMany({
    where: {
      permissions: { some: { permission: { deletedAt: null, name: { in: [...roles] } } } },
    },
    select: {
      id: true,
      name: true,
      permissions: {
        where: { permission: { deletedAt: null } },
        select: { permission: { select: { name: true } } },
      },
    },
    orderBy: { name: 'asc' },
  });
}

export async function userRoles(userIds: string[]) {
  const rows = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: {
      id: true,
      permissions: {
        where: { permission: { deletedAt: null } },
        select: { permission: { select: { name: true } } },
      },
    },
  });
  return new Map(rows.map((r) => [r.id, r.permissions.map((p) => p.permission.name)]));
}

/** Grava a ata do sistema anterior (histórico); carregar duas vezes não duplica. */
export async function upsertLegacyMinute(data: {
  legacyId: string;
  fundId: string;
  meetingDate: string;
  title: string;
  agenda: string | null;
  decision: string;
  conditions: string | null;
  notes: string | null;
  esg: Prisma.InputJsonValue;
  legacyRef: Prisma.InputJsonValue;
  createdAt: Date;
  items: { side: string; instrumentId: string | null; assetLabel: string; maxAmount: number }[];
}) {
  const existing = await prisma.committeeMinute.findFirst({
    where: { legacy: true, legacyRef: { path: ['id_sistema_anterior'], equals: data.legacyId } },
    select: { id: true },
  });
  if (existing) return { id: existing.id, created: false };
  const created = await prisma.committeeMinute.create({
    data: {
      fundId: data.fundId,
      meetingDate: day(data.meetingDate),
      title: data.title,
      agenda: data.agenda,
      status: 'fechada',
      decision: data.decision,
      conditions: data.conditions,
      notes: data.notes,
      esg: data.esg,
      legacy: true,
      legacyRef: data.legacyRef,
      createdAt: data.createdAt,
      closedAt: data.createdAt,
      items: {
        create: data.items.map((item, i) => ({ ...item, sortOrder: i })),
      },
    },
  });
  return { id: created.id, created: true };
}

export async function fundIdByCnpj(cnpj: string): Promise<string | null> {
  const fund = await prisma.fund.findUnique({ where: { cnpj }, select: { id: true } });
  return fund?.id ?? null;
}
