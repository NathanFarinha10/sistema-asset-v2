import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import { BUILT_IN_FEE_TYPES, type FeeStep } from '../utils/fundFees';

/**
 * O cronograma de taxas (catálogo de tipos e taxas com vigência) e os documentos do fundo. Nada se
 * apaga: a taxa se encerra, o tipo se inativa e o documento se retira com motivo.
 */

const toDate = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/* ------------------------------------ tipos de taxa ------------------------------------ */

/**
 * O catálogo de tipos. Os padrões nascem na primeira leitura (idempotente), para o banco não
 * depender de um passo de carga.
 */
export async function feeTypes() {
  const existing = await prisma.fundFeeType.findMany({ select: { code: true } });
  const known = new Set(existing.map((t) => t.code));
  const missing = BUILT_IN_FEE_TYPES.filter((t) => !known.has(t.code));
  if (missing.length > 0) {
    await prisma.fundFeeType.createMany({
      data: missing.map((t) => ({ code: t.code, name: t.name, builtIn: true })),
      skipDuplicates: true,
    });
  }
  return prisma.fundFeeType.findMany({
    orderBy: [{ builtIn: 'desc' }, { name: 'asc' }],
  });
}

export async function findFeeType(id: string) {
  return prisma.fundFeeType.findUnique({ where: { id } });
}

export async function findFeeTypeByCode(code: string) {
  return prisma.fundFeeType.findUnique({ where: { code } });
}

export async function createFeeType(data: {
  code: string;
  name: string;
  createdBy: string | null;
}) {
  const created = await prisma.fundFeeType.create({ data, select: { id: true } });
  return created.id;
}

export async function updateFeeType(id: string, data: { name?: string; active?: boolean }) {
  await prisma.fundFeeType.update({ where: { id }, data });
}

/* ------------------------------------ taxas ------------------------------------ */

export async function feesOf(fundId: string) {
  return prisma.fundFee.findMany({
    where: { fundId },
    include: {
      type: { select: { id: true, code: true, name: true } },
      steps: { orderBy: { upToMonth: 'asc' } },
    },
    orderBy: [{ validTo: { sort: 'desc', nulls: 'first' } }, { validFrom: 'desc' }],
  });
}

export async function openFeesOf(fundId: string) {
  return prisma.fundFee.findMany({
    where: { fundId, validTo: null },
    select: { typeId: true, classId: true },
  });
}

export async function findFee(id: string) {
  return prisma.fundFee.findUnique({ where: { id } });
}

export async function createFee(data: {
  fundId: string;
  classId: string | null;
  typeId: string;
  rate: number | null;
  base: string;
  minMonthly: number | null;
  steps: readonly FeeStep[];
  notes: string | null;
  validFrom: string;
  createdBy: string | null;
}) {
  const { steps, ...fee } = data;
  // A taxa e os degraus nascem juntos, numa só escrita (transação).
  const created = await prisma.fundFee.create({
    data: {
      ...fee,
      validFrom: toDate(fee.validFrom),
      steps: {
        create: steps.map((s) => ({
          upToMonth: s.upToMonth,
          rate: s.rate,
          minMonthly: s.minMonthly,
        })),
      },
    },
    select: { id: true },
  });
  return created.id;
}

export async function endFee(id: string, until: string, by: string | null, now: Date) {
  await prisma.fundFee.update({
    where: { id },
    data: { validTo: toDate(until), endedBy: by, endedAt: now },
  });
}

/** Os nomes das subclasses (o nome vigente), para dizer a que subclasse a taxa se aplica. */
export async function classNames(fundId: string) {
  const rows = await prisma.fundClassVersion.findMany({
    where: { knownTo: null, fundClass: { fundId } },
    orderBy: { validFrom: 'asc' },
    select: { classId: true, name: true },
  });
  return new Map(rows.map((r) => [r.classId, r.name]));
}

export async function classBelongsTo(classId: string, fundId: string) {
  return (await prisma.fundClass.count({ where: { id: classId, fundId } })) > 0;
}

export async function fundExists(fundId: string) {
  return (await prisma.fund.count({ where: { id: fundId } })) > 0;
}

/* ------------------------------------ outros prestadores ------------------------------------ */

export async function extraProvidersOf(fundId: string) {
  return prisma.fundExtraProvider.findMany({
    where: { fundId },
    orderBy: [
      { validTo: { sort: 'desc', nulls: 'first' } },
      { role: 'asc' },
      { validFrom: 'desc' },
    ],
  });
}

export async function findExtraProvider(id: string) {
  return prisma.fundExtraProvider.findUnique({ where: { id } });
}

export async function createExtraProvider(data: {
  fundId: string;
  role: string;
  cnpj: string;
  name: string;
  validFrom: string;
  createdBy: string | null;
}) {
  const created = await prisma.fundExtraProvider.create({
    data: { ...data, validFrom: toDate(data.validFrom) },
    select: { id: true },
  });
  return created.id;
}

export async function endExtraProvider(id: string, until: string, by: string | null, now: Date) {
  await prisma.fundExtraProvider.update({
    where: { id },
    data: { validTo: toDate(until), endedBy: by, endedAt: now },
  });
}

/* ------------------------------------ documentos ------------------------------------ */

export async function documentsOf(fundId: string) {
  return prisma.fundDocument.findMany({
    where: { fundId },
    orderBy: [{ refDate: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function findDocument(id: string) {
  return prisma.fundDocument.findUnique({ where: { id } });
}

export async function createDocument(data: Prisma.FundDocumentUncheckedCreateInput) {
  const created = await prisma.fundDocument.create({ data, select: { id: true } });
  return created.id;
}

export async function withdrawDocument(id: string, by: string | null, reason: string, now: Date) {
  await prisma.fundDocument.update({
    where: { id },
    data: { withdrawnAt: now, withdrawnBy: by, withdrawReason: reason },
  });
}

export async function userNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.user.findMany({
    where: { id: { in: wanted } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((r) => [r.id, r.name]));
}
