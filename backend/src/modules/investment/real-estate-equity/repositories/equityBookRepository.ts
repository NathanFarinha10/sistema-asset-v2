import type { Prisma } from '@prisma/client';

import {
  asOfWhere,
  type AsOf,
  type BitemporalRow,
  type WritePlan,
} from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

import type { AllocationInput } from '../utils/bookRules';

/**
 * Os books do Real Estate Equity. A identidade é imutável (`equity_books`); o nome e as alocações
 * vivem nas versões, bitemporais (ADR 0004): trocar a lista fecha o conhecimento da versão antiga,
 * encerrar o book fecha a vigência. Nada se apaga (o sistema anterior excluía e deixava o id órfão
 * dentro do book).
 */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

export interface BookData {
  name: string;
  notes: string | null;
  allocations: AllocationInput[];
  recordedBy: string | null;
}

const toAllocations = (value: unknown): AllocationInput[] =>
  (Array.isArray(value) ? value : []).map((item) => {
    const row = item as Partial<AllocationInput>;
    return { instrumentId: String(row.instrumentId), stakePct: Number(row.stakePct) };
  });

/** As versões do book que o sistema conhece hoje (o conhecimento em aberto). */
export async function knownVersions(bookId: string): Promise<BitemporalRow<BookData>[]> {
  const rows = await prisma.equityBookVersion.findMany({
    where: { bookId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map((row) => ({
    rowId: row.id,
    entityId: row.bookId,
    data: {
      name: row.name,
      notes: row.notes,
      allocations: toAllocations(row.allocations),
      recordedBy: row.recordedBy,
    },
    validFrom: row.validFrom,
    validTo: row.validTo,
    knownFrom: row.knownFrom,
    knownTo: row.knownTo,
  }));
}

export async function bookExists(bookId: string): Promise<boolean> {
  return (await prisma.equityBook.count({ where: { id: bookId } })) > 0;
}

export async function createBookIdentity(createdBy: string | null): Promise<string> {
  const row = await prisma.equityBook.create({ data: { createdBy }, select: { id: true } });
  return row.id;
}

/** Aplica o plano bitemporal do book numa transação. */
export async function recordBook(bookId: string, plan: WritePlan<BookData>) {
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.equityBookVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.equityBookVersion.createMany({
      data: plan.insert.map((row) => ({
        bookId,
        name: row.data.name,
        notes: row.data.notes,
        allocations: toJson(row.data.allocations),
        recordedBy: row.data.recordedBy,
        validFrom: row.validFrom,
        validTo: row.validTo,
        knownFrom: row.knownFrom,
        knownTo: row.knownTo,
      })),
    });
  });
}

/** Os books vigentes numa data, como se sabia. */
export async function booksAt(asOf: AsOf) {
  const rows = await prisma.equityBookVersion.findMany({
    where: asOfWhere(asOf),
    orderBy: { name: 'asc' },
  });
  return rows.map((row) => ({
    bookId: row.bookId,
    name: row.name,
    notes: row.notes,
    allocations: toAllocations(row.allocations),
    validFrom: row.validFrom,
    knownFrom: row.knownFrom,
    recordedBy: row.recordedBy,
  }));
}

/** O book vigente numa data, como se sabia; nulo se não existia ou já tinha sido encerrado. */
export async function bookAt(bookId: string, asOf: AsOf) {
  const row = await prisma.equityBookVersion.findFirst({ where: { bookId, ...asOfWhere(asOf) } });
  if (!row) return null;
  return {
    bookId: row.bookId,
    name: row.name,
    notes: row.notes,
    allocations: toAllocations(row.allocations),
    validFrom: row.validFrom,
    knownFrom: row.knownFrom,
    recordedBy: row.recordedBy,
  };
}

/** O histórico do book: cada versão que o sistema conhece, da mais nova à mais antiga. */
export async function bookHistory(bookId: string) {
  const rows = await prisma.equityBookVersion.findMany({
    where: { bookId, knownTo: null },
    orderBy: { validFrom: 'desc' },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    allocations: toAllocations(row.allocations).length,
    validFrom: row.validFrom,
    validTo: row.validTo,
    knownFrom: row.knownFrom,
    recordedBy: row.recordedBy,
  }));
}

export async function userNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(users.map((user) => [user.id, user.name]));
}
