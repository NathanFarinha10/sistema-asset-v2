import type { Prisma } from '@prisma/client';

import { planEndValidity, planRecordFact, type BitemporalRow } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

import type { FieldSource } from '../utils/fundEdit';
import type { AccountFields } from '../utils/fundAccount';

/**
 * As contas do fundo, com vigência (ADR 0004): editar abre uma versão nova, encerrar fecha a
 * vigência. Nada se apaga. Marcar a principal e tirar a marca das outras vai numa transação só
 * (pacote pagina-fundo, armadilha 9).
 */

type Tx = Prisma.TransactionClient;

interface AccountData extends AccountFields {
  fieldSources: Record<string, FieldSource>;
  recordedBy: string | null;
}

type AccountVersionRow = Prisma.FundAccountVersionGetPayload<object>;

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

const toRow = (v: AccountVersionRow): BitemporalRow<AccountData> => ({
  rowId: v.id,
  entityId: v.accountId,
  data: {
    classId: v.classId,
    label: v.label,
    kind: v.kind,
    bankCode: v.bankCode,
    bankName: v.bankName,
    branch: v.branch,
    accountNumber: v.accountNumber,
    accountDigit: v.accountDigit,
    accountType: v.accountType,
    currency: v.currency,
    identifier: v.identifier,
    primary: v.primary,
    notes: v.notes,
    fieldSources: (v.fieldSources ?? {}) as Record<string, FieldSource>,
    recordedBy: v.recordedBy,
  },
  validFrom: v.validFrom,
  validTo: v.validTo,
  knownFrom: v.knownFrom,
  knownTo: v.knownTo,
});

const toCreate = (
  accountId: string,
  row: Omit<BitemporalRow<AccountData>, 'rowId' | 'entityId'>,
) => {
  const d = row.data;
  return {
    accountId,
    classId: d.classId,
    label: d.label,
    kind: d.kind,
    bankCode: d.bankCode,
    bankName: d.bankName,
    branch: d.branch,
    accountNumber: d.accountNumber,
    accountDigit: d.accountDigit,
    accountType: d.accountType,
    currency: d.currency,
    identifier: d.identifier,
    primary: d.primary,
    notes: d.notes,
    fieldSources: toJson(d.fieldSources),
    recordedBy: d.recordedBy,
    validFrom: row.validFrom,
    validTo: row.validTo,
    knownFrom: row.knownFrom,
    knownTo: row.knownTo,
  };
};

async function knownRows(tx: Tx, accountId: string) {
  const rows = await tx.fundAccountVersion.findMany({
    where: { accountId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map(toRow);
}

async function recordVersion(
  tx: Tx,
  accountId: string,
  data: AccountData,
  validFrom: Date,
  validTo: Date | null,
  now: Date,
) {
  const plan = planRecordFact(await knownRows(tx, accountId), {
    entityId: accountId,
    data,
    validFrom,
    validTo,
    knownAt: now,
  });
  for (const closing of plan.closeKnowledge) {
    await tx.fundAccountVersion.update({
      where: { id: closing.rowId },
      data: { knownTo: closing.knownTo },
    });
  }
  await tx.fundAccountVersion.createMany({
    data: plan.insert.map((row) => toCreate(accountId, row)),
  });
}

/** A conta e o fundo dela (para a trava de que a conta é do fundo informado). */
export async function findAccount(accountId: string) {
  return prisma.fundAccount.findUnique({
    where: { id: accountId },
    select: { id: true, fundId: true },
  });
}

/** A versão vigente agora de cada conta aberta do fundo. */
export async function openAccounts(fundId: string, now: Date) {
  const rows = await prisma.fundAccountVersion.findMany({
    where: {
      account: { fundId },
      knownTo: null,
      validFrom: { lte: now },
      OR: [{ validTo: null }, { validTo: { gt: now } }],
    },
  });
  return rows.map(toRow);
}

export async function fundExists(fundId: string) {
  return (await prisma.fund.findUnique({ where: { id: fundId }, select: { id: true } })) !== null;
}

export async function fundClassIds(fundId: string) {
  const rows = await prisma.fundClass.findMany({ where: { fundId }, select: { id: true } });
  return rows.map((r) => r.id);
}

/**
 * Grava a conta (nova, se `accountId` é nulo) e tira a marca de principal das contas em
 * `demote`, tudo numa transação.
 */
export async function saveAccount(params: {
  fundId: string;
  accountId: string | null;
  fields: AccountFields;
  fieldSources: Record<string, FieldSource>;
  demote: BitemporalRow<AccountData>[];
  by: string | null;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    const accountId =
      params.accountId ??
      (
        await tx.fundAccount.create({
          data: { fundId: params.fundId, createdBy: params.by },
          select: { id: true },
        })
      ).id;
    for (const other of params.demote) {
      await recordVersion(
        tx,
        other.entityId,
        { ...other.data, primary: false, recordedBy: params.by },
        params.now,
        other.validTo,
        params.now,
      );
    }
    await recordVersion(
      tx,
      accountId,
      { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
      params.now,
      null,
      params.now,
    );
    return accountId;
  });
}

/** Encerra a conta numa data: deixa de valer, e o histórico fica. */
export async function endAccount(accountId: string, endedOn: Date, now: Date) {
  await prisma.$transaction(async (tx) => {
    const plan = planEndValidity(await knownRows(tx, accountId), {
      entityId: accountId,
      validTo: endedOn,
      knownAt: now,
    });
    for (const closing of plan.closeKnowledge) {
      await tx.fundAccountVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.fundAccountVersion.createMany({
      data: plan.insert.map((row) => toCreate(accountId, row)),
    });
  });
}
