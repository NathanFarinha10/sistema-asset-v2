import { Prisma } from '@prisma/client';

import { annulFundMovements } from '@shared/database/fundMovements';
import { prisma } from '@shared/database/prisma';

const day = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

const currentName = {
  versions: { where: { knownTo: null, validTo: null }, select: { name: true }, take: 1 },
} as const;

/** A subclasse com o fundo dela (para gravar a boleta no fundo certo). */
export function findClass(classId: string) {
  return prisma.fundClass.findUnique({
    where: { id: classId },
    select: { id: true, fundId: true },
  });
}

/** O ativo do cadastro, com o nome vigente. */
export function findInstrument(instrumentId: string) {
  return prisma.instrument.findUnique({
    where: { id: instrumentId },
    select: { id: true, versions: currentName.versions },
  });
}

export function createBoleta(data: Prisma.BoletaUncheckedCreateInput) {
  return prisma.boleta.create({ data, select: { id: true } });
}

/** Cancela a boleta que ainda está registrada; devolve `false` se ela mudou de situação. */
export async function cancelBoleta(id: string, by: string, reason: string, now: Date) {
  const result = await prisma.boleta.updateMany({
    where: { id, status: 'registrada' },
    data: { status: 'cancelada', cancelledAt: now, cancelledBy: by, cancelReason: reason },
  });
  return result.count === 1;
}

export function findBoleta(id: string) {
  return prisma.boleta.findUnique({
    where: { id },
    select: { id: true, fundId: true, status: true },
  });
}

/** A boleta inteira, com a operação da esteira que a usa, para a correção. */
export function findBoletaForEdit(id: string) {
  return prisma.boleta.findUnique({
    where: { id },
    select: {
      id: true,
      fundId: true,
      classId: true,
      kind: true,
      tradeDate: true,
      settlementDate: true,
      instrumentId: true,
      quantity: true,
      unitPrice: true,
      costs: true,
      description: true,
      counterparty: true,
      sourceRef: true,
      status: true,
      booking: { select: { operationId: true } },
    },
  });
}

/**
 * Grava a correção e a revisão (antes e depois) numa transação, só enquanto a boleta continua
 * registrada. Devolve `false` se ela mudou de situação no meio do caminho.
 */
export function reviseBoleta(
  id: string,
  data: Prisma.BoletaUncheckedUpdateManyInput,
  revision: { before: Prisma.InputJsonValue; after: Prisma.InputJsonValue; reason: string },
  by: string,
  now: Date,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const result = await tx.boleta.updateMany({ where: { id, status: 'registrada' }, data });
    if (result.count !== 1) return false;
    await tx.boletaRevision.create({
      data: {
        boletaId: id,
        before: revision.before,
        after: revision.after,
        reason: revision.reason,
        revisedBy: by,
        revisedAt: now,
      },
    });
    return true;
  });
}

/** As correções da boleta, da mais recente para a mais antiga, com o nome de quem corrigiu. */
export async function listRevisions(boletaId: string) {
  const rows = await prisma.boletaRevision.findMany({
    where: { boletaId },
    orderBy: { revisedAt: 'desc' },
  });
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.revisedBy ?? ''))].filter(Boolean) } },
    select: { id: true, name: true },
  });
  const names = new Map(users.map((u) => [u.id, u.name]));
  return rows.map((row) => ({
    row,
    by: row.revisedBy ? (names.get(row.revisedBy) ?? null) : null,
  }));
}

const movementInclude = {
  fund: { select: { cnpj: true, versions: currentName.versions } },
  fundClass: { select: { versions: currentName.versions } },
  instrument: { select: { versions: currentName.versions } },
  boleta: { select: { id: true, description: true, source: true, status: true } },
} satisfies Prisma.FundMovementInclude;

export type MovementRow = Prisma.FundMovementGetPayload<{ include: typeof movementInclude }>;

const MAX_ROWS = 1000;

export async function listMovements(filter: {
  /** Os fundos a listar (o escopo por gestora); sem ele, todos. Lista vazia não traz nada. */
  fundIds?: string[];
  classId?: string;
  instrumentId?: string;
  from?: string;
  to?: string;
  kind?: 'compra' | 'venda';
  includeAnnulled: boolean;
}): Promise<{ rows: MovementRow[]; truncated: boolean }> {
  const rows = await prisma.fundMovement.findMany({
    where: {
      ...(filter.fundIds ? { fundId: { in: filter.fundIds } } : {}),
      ...(filter.classId ? { classId: filter.classId } : {}),
      ...(filter.instrumentId ? { instrumentId: filter.instrumentId } : {}),
      ...(filter.kind ? { kind: filter.kind } : {}),
      ...(filter.from || filter.to
        ? {
            movementDate: {
              ...(filter.from ? { gte: day(filter.from) } : {}),
              ...(filter.to ? { lte: day(filter.to) } : {}),
            },
          }
        : {}),
      ...(filter.includeAnnulled ? {} : { annulledAt: null }),
    },
    include: movementInclude,
    orderBy: [{ movementDate: 'desc' }, { recordedAt: 'desc' }],
    take: MAX_ROWS + 1,
  });
  return { rows: rows.slice(0, MAX_ROWS), truncated: rows.length > MAX_ROWS };
}

export function findMovement(id: string) {
  return prisma.fundMovement.findUnique({
    where: { id },
    select: { id: true, fundId: true, annulledAt: true },
  });
}

/** Anula a movimentação (e devolve a boleta que ela cumpriu): tudo numa transação. */
export function annulMovement(id: string, by: string, reason: string, now: Date) {
  return prisma.$transaction(async (tx) => annulFundMovements(tx, { id }, { by, reason, now }));
}
