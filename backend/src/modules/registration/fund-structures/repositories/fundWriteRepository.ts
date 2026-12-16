import type { Prisma } from '@prisma/client';

import { planEndValidity, planRecordFact, type BitemporalRow } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';
import { closeWorkItems } from '@shared/database/workQueue';

import type { ClassFields, FieldSource, FundFields } from '../utils/fundEdit';
import { emptyClassSheet } from '../utils/fundSheet';

import { classSheetColumns, classSheetOf, fundSheetColumns, fundSheetOf } from './sheetRows';

/**
 * A escrita de fundos e subclasses. Versão de fundo e de subclasse são bitemporais (ADR 0004): editar
 * fecha o conhecimento da linha antiga e abre a nova, e encerrar a subclasse é terminar a
 * vigência. Nada se apaga.
 */

type Tx = Prisma.TransactionClient;

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

const num = (value: { toNumber(): number } | null): number | null =>
  value === null ? null : value.toNumber();

async function closePendencies(
  tx: Tx,
  subjectId: string,
  kinds: string[],
  by: string | null,
  now: Date,
) {
  if (kinds.length === 0) return;
  await closeWorkItems(tx, {
    origin: 'cadastro',
    subjectId,
    kinds,
    status: 'RESOLVED',
    comment: 'Resolvido no Cadastro.',
    actorId: by,
    now,
  });
}

/* ------------------------------------ fundo ------------------------------------ */

interface FundData extends FundFields {
  fieldSources: Record<string, FieldSource>;
  recordedBy: string | null;
}

type FundVersionRow = Prisma.FundVersionGetPayload<object>;

const toFundRow = (v: FundVersionRow): BitemporalRow<FundData> => ({
  rowId: v.id,
  entityId: v.fundId,
  data: {
    name: v.name,
    anbimaTypeCode: v.anbimaTypeCode,
    manager: { cnpj: v.managerCnpj, name: v.managerName },
    administrator: { cnpj: v.administratorCnpj, name: v.administratorName },
    custodian: { cnpj: v.custodianCnpj, name: v.custodianName },
    auditor: { cnpj: v.auditorCnpj, name: v.auditorName },
    registrar: { cnpj: v.registrarCnpj, name: v.registrarName },
    distributor: { cnpj: v.distributorCnpj, name: v.distributorName },
    listed: v.listed,
    listingVenue: v.listingVenue,
    ticker: v.ticker,
    portfolioManagerUserId: v.portfolioManagerUserId,
    condominium: v.condominium,
    managementFee: num(v.managementFee),
    administrationFee: num(v.administrationFee),
    custodyFee: num(v.custodyFee),
    applicationQuotaDays: v.applicationQuotaDays,
    applicationSettlementDays: v.applicationSettlementDays,
    redemptionQuotaDays: v.redemptionQuotaDays,
    redemptionSettlementDays: v.redemptionSettlementDays,
    termsDayCount: v.termsDayCount,
    sheet: fundSheetOf(v),
    fieldSources: (v.fieldSources ?? {}) as Record<string, FieldSource>,
    recordedBy: v.recordedBy,
  },
  validFrom: v.validFrom,
  validTo: v.validTo,
  knownFrom: v.knownFrom,
  knownTo: v.knownTo,
});

const fundCreate = (fundId: string, row: Omit<BitemporalRow<FundData>, 'rowId' | 'entityId'>) => {
  const d = row.data;
  return {
    fundId,
    name: d.name,
    anbimaTypeCode: d.anbimaTypeCode,
    managerCnpj: d.manager.cnpj,
    managerName: d.manager.name,
    administratorCnpj: d.administrator.cnpj,
    administratorName: d.administrator.name,
    custodianCnpj: d.custodian.cnpj,
    custodianName: d.custodian.name,
    auditorCnpj: d.auditor.cnpj,
    auditorName: d.auditor.name,
    registrarCnpj: d.registrar.cnpj,
    registrarName: d.registrar.name,
    distributorCnpj: d.distributor.cnpj,
    distributorName: d.distributor.name,
    listed: d.listed,
    listingVenue: d.listingVenue,
    ticker: d.ticker,
    portfolioManagerUserId: d.portfolioManagerUserId,
    condominium: d.condominium,
    managementFee: d.managementFee,
    administrationFee: d.administrationFee,
    custodyFee: d.custodyFee,
    applicationQuotaDays: d.applicationQuotaDays,
    applicationSettlementDays: d.applicationSettlementDays,
    redemptionQuotaDays: d.redemptionQuotaDays,
    redemptionSettlementDays: d.redemptionSettlementDays,
    termsDayCount: d.termsDayCount,
    ...fundSheetColumns(d.sheet),
    fieldSources: toJson(d.fieldSources),
    recordedBy: d.recordedBy,
    validFrom: row.validFrom,
    validTo: row.validTo,
    knownFrom: row.knownFrom,
    knownTo: row.knownTo,
  };
};

export async function knownFundVersions(fundId: string) {
  const rows = await prisma.fundVersion.findMany({
    where: { fundId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map(toFundRow);
}

export async function fundIdByCnpj(cnpj: string) {
  return (await prisma.fund.findUnique({ where: { cnpj }, select: { id: true } }))?.id ?? null;
}

/** Cria o fundo com a primeira versão e, se pedido, a classe única. */
export async function createFund(params: {
  cnpj: string;
  fields: FundFields;
  fieldSources: Record<string, FieldSource>;
  singleClass: boolean;
  validFrom: Date;
  by: string | null;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    const fund = await tx.fund.create({
      data: { cnpj: params.cnpj, createdBy: params.by },
      select: { id: true },
    });
    await tx.fundVersion.create({
      data: fundCreate(fund.id, {
        data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
        validFrom: params.validFrom,
        validTo: null,
        knownFrom: params.now,
        knownTo: null,
      }),
    });
    if (params.singleClass) {
      await insertClass(tx, {
        fundId: fund.id,
        fields: {
          name: 'Classe única',
          kind: 'unica',
          kindSource: 'classe_unica',
          managementFee: null,
          administrationFee: null,
          custodyFee: null,
          sheet: emptyClassSheet(),
        },
        fieldSources: {},
        isin: null,
        validFrom: params.validFrom,
        by: params.by,
        now: params.now,
      });
    }
    return fund.id;
  });
}

export async function recordFundVersion(params: {
  fundId: string;
  known: BitemporalRow<FundData>[];
  fields: FundFields;
  fieldSources: Record<string, FieldSource>;
  validFrom: Date;
  validTo: Date | null;
  resolved: string[];
  by: string | null;
  now: Date;
}) {
  const plan = planRecordFact(params.known, {
    entityId: params.fundId,
    data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
    validFrom: params.validFrom,
    validTo: params.validTo,
    knownAt: params.now,
  });
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.fundVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.fundVersion.createMany({
      data: plan.insert.map((row) => fundCreate(params.fundId, row)),
    });
    await closePendencies(tx, params.fundId, params.resolved, params.by, params.now);
  });
}

/** Quem criou o fundo (nulo = veio da carga) e quanta coisa já aponta para ele. */
export async function fundUsage(fundId: string) {
  const fund = await prisma.fund.findUnique({ where: { id: fundId }, select: { createdBy: true } });
  if (!fund) return null;
  const where = { fundId };
  const [positions, boletas, movements, operations, obligations] = await Promise.all([
    prisma.adminPosition.count({ where }),
    prisma.boleta.count({ where }),
    prisma.fundMovement.count({ where }),
    prisma.tradeOperation.count({ where }),
    prisma.obligationSeries.count({ where }),
  ]);
  return {
    manual: fund.createdBy !== null,
    references: positions + boletas + movements + operations + obligations,
  };
}

/** Encerra o fundo e as subclasses abertas agora: deixam de valer, e o histórico fica. */
export async function endFund(fundId: string, by: string | null, now: Date) {
  await prisma.$transaction(async (tx) => {
    for (const row of await tx.fundVersion.findMany({
      where: { fundId, knownTo: null, validTo: null },
    })) {
      await tx.fundVersion.update({ where: { id: row.id }, data: { knownTo: now } });
      if (row.validFrom.getTime() < now.getTime()) {
        await tx.fundVersion.create({
          data: fundCreate(fundId, {
            ...toFundRow(row),
            validTo: now,
            knownFrom: now,
            knownTo: null,
          }),
        });
      }
    }
    for (const row of await tx.fundClassVersion.findMany({
      where: { fundClass: { fundId }, knownTo: null, validTo: null },
    })) {
      await tx.fundClassVersion.update({ where: { id: row.id }, data: { knownTo: now } });
      if (row.validFrom.getTime() < now.getTime()) {
        await tx.fundClassVersion.create({
          data: classCreate(row.classId, {
            ...toClassRow(row),
            validTo: now,
            knownFrom: now,
            knownTo: null,
          }),
        });
      }
    }
    await closeWorkItems(tx, {
      origin: 'cadastro',
      subjectId: fundId,
      status: 'CANCELED',
      comment: 'O fundo foi encerrado.',
      actorId: by,
      now,
    });
  });
}

/* ------------------------------------ subclasse ------------------------------------ */

interface ClassData extends ClassFields {
  fieldSources: Record<string, FieldSource>;
  recordedBy: string | null;
}

type ClassVersionRow = Prisma.FundClassVersionGetPayload<object>;

const toClassRow = (v: ClassVersionRow): BitemporalRow<ClassData> => ({
  rowId: v.id,
  entityId: v.classId,
  data: {
    name: v.name,
    kind: v.kind as ClassFields['kind'],
    kindSource: v.kindSource,
    managementFee: num(v.managementFee),
    administrationFee: num(v.administrationFee),
    custodyFee: num(v.custodyFee),
    sheet: classSheetOf(v),
    fieldSources: (v.fieldSources ?? {}) as Record<string, FieldSource>,
    recordedBy: v.recordedBy,
  },
  validFrom: v.validFrom,
  validTo: v.validTo,
  knownFrom: v.knownFrom,
  knownTo: v.knownTo,
});

const classCreate = (
  classId: string,
  row: Omit<BitemporalRow<ClassData>, 'rowId' | 'entityId'>,
) => ({
  classId,
  name: row.data.name,
  kind: row.data.kind,
  kindSource: row.data.kindSource,
  managementFee: row.data.managementFee,
  administrationFee: row.data.administrationFee,
  custodyFee: row.data.custodyFee,
  ...classSheetColumns(row.data.sheet),
  fieldSources: toJson(row.data.fieldSources),
  recordedBy: row.data.recordedBy,
  validFrom: row.validFrom,
  validTo: row.validTo,
  knownFrom: row.knownFrom,
  knownTo: row.knownTo,
});

export async function findClass(classId: string) {
  return prisma.fundClass.findUnique({
    where: { id: classId },
    select: { id: true, fundId: true },
  });
}

export async function knownClassVersions(classId: string) {
  const rows = await prisma.fundClassVersion.findMany({
    where: { classId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map(toClassRow);
}

/** Os tipos das subclasses abertas do fundo hoje (menos `exceptClassId`). */
export async function openClassKinds(fundId: string, now: Date, exceptClassId?: string) {
  const rows = await prisma.fundClassVersion.findMany({
    where: {
      knownTo: null,
      validFrom: { lte: now },
      OR: [{ validTo: null }, { validTo: { gt: now } }],
      fundClass: { fundId, ...(exceptClassId ? { id: { not: exceptClassId } } : {}) },
    },
    select: { kind: true },
  });
  return rows.map((r) => r.kind);
}

/** A subclasse que já tem esse ISIN hoje, se houver. */
export async function classIsinOwner(isin: string) {
  const row = await prisma.fundClassIdentifier.findFirst({
    where: { kind: 'isin', value: isin, knownTo: null, validTo: null },
    select: { classId: true },
  });
  return row?.classId ?? null;
}

async function insertClass(
  tx: Tx,
  params: {
    fundId: string;
    fields: ClassFields;
    fieldSources: Record<string, FieldSource>;
    isin: string | null;
    validFrom: Date;
    by: string | null;
    now: Date;
  },
) {
  const created = await tx.fundClass.create({
    data: { fundId: params.fundId, createdBy: params.by },
    select: { id: true },
  });
  await tx.fundClassVersion.create({
    data: classCreate(created.id, {
      data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
      validFrom: params.validFrom,
      validTo: null,
      knownFrom: params.now,
      knownTo: null,
    }),
  });
  if (params.isin) {
    await tx.fundClassIdentifier.create({
      data: {
        classId: created.id,
        kind: 'isin',
        value: params.isin,
        source: 'manual',
        validFrom: params.validFrom,
        knownFrom: params.now,
        recordedBy: params.by,
      },
    });
  }
  return created.id;
}

export async function createClass(params: Parameters<typeof insertClass>[1]) {
  return prisma.$transaction((tx) => insertClass(tx, params));
}

export async function addClassIsin(classId: string, isin: string, by: string | null, now: Date) {
  await prisma.fundClassIdentifier.create({
    data: {
      classId,
      kind: 'isin',
      value: isin,
      source: 'manual',
      validFrom: now,
      knownFrom: now,
      recordedBy: by,
    },
  });
}

export async function recordClassVersion(params: {
  classId: string;
  known: BitemporalRow<ClassData>[];
  fields: ClassFields;
  fieldSources: Record<string, FieldSource>;
  validFrom: Date;
  validTo: Date | null;
  resolved: string[];
  by: string | null;
  now: Date;
}) {
  const plan = planRecordFact(params.known, {
    entityId: params.classId,
    data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
    validFrom: params.validFrom,
    validTo: params.validTo,
    knownAt: params.now,
  });
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.fundClassVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.fundClassVersion.createMany({
      data: plan.insert.map((row) => classCreate(params.classId, row)),
    });
    await closePendencies(tx, params.classId, params.resolved, params.by, params.now);
  });
}

/** Encerra a subclasse em `endedOn`: o que valia antes continua; depois, nada vale. */
export async function endClass(params: {
  classId: string;
  known: BitemporalRow<ClassData>[];
  endedOn: Date;
  now: Date;
}) {
  const plan = planEndValidity(params.known, {
    entityId: params.classId,
    validTo: params.endedOn,
    knownAt: params.now,
  });
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.fundClassVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.fundClassVersion.createMany({
      data: plan.insert.map((row) => classCreate(params.classId, row)),
    });
  });
}

/* ------------------------------------ correspondências ------------------------------------ */

/** O nome do fundo numa fonte já está cadastrado para ele? */
export async function fundLabelExists(fundId: string, value: string, source: string) {
  const rows = await prisma.fundIdentifier.findMany({
    where: { fundId, kind: 'rotulo_fonte', source, knownTo: null, validTo: null },
    select: { value: true },
  });
  const fold = (text: string) => text.trim().toLowerCase();
  return rows.some((row) => fold(row.value) === fold(value));
}

export async function addFundLabel(params: {
  fundId: string;
  value: string;
  source: string;
  by: string | null;
  now: Date;
}) {
  const created = await prisma.fundIdentifier.create({
    data: {
      fundId: params.fundId,
      kind: 'rotulo_fonte',
      value: params.value,
      source: params.source,
      validFrom: params.now,
      knownFrom: params.now,
      recordedBy: params.by,
    },
    select: { id: true },
  });
  return created.id;
}

export async function classLabelExists(classId: string, value: string, source: string) {
  const rows = await prisma.fundClassIdentifier.findMany({
    where: { classId, kind: 'rotulo_fonte', source, knownTo: null, validTo: null },
    select: { value: true },
  });
  const fold = (text: string) => text.trim().toLowerCase();
  return rows.some((row) => fold(row.value) === fold(value));
}

export async function addClassLabel(params: {
  classId: string;
  value: string;
  source: string;
  by: string | null;
  now: Date;
}) {
  const created = await prisma.fundClassIdentifier.create({
    data: {
      classId: params.classId,
      kind: 'rotulo_fonte',
      value: params.value,
      source: params.source,
      validFrom: params.now,
      knownFrom: params.now,
      recordedBy: params.by,
    },
    select: { id: true },
  });
  return created.id;
}

/** Encerra a correspondência de um fundo: a linha antiga fica no histórico, fechada. */
export async function endFundIdentifier(id: string, by: string | null, now: Date) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.fundIdentifier.findFirst({ where: { id, knownTo: null, validTo: null } });
    if (!row) return false;
    await tx.fundIdentifier.update({ where: { id }, data: { knownTo: now } });
    await tx.fundIdentifier.create({
      data: {
        fundId: row.fundId,
        kind: row.kind,
        value: row.value,
        source: row.source,
        firstSeenOn: row.firstSeenOn,
        lastSeenOn: row.lastSeenOn,
        validFrom: row.validFrom,
        validTo: now,
        knownFrom: now,
        recordedBy: by,
      },
    });
    return true;
  });
}

export async function endClassIdentifier(id: string, by: string | null, now: Date) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.fundClassIdentifier.findFirst({
      where: { id, knownTo: null, validTo: null },
    });
    if (!row) return false;
    await tx.fundClassIdentifier.update({ where: { id }, data: { knownTo: now } });
    await tx.fundClassIdentifier.create({
      data: {
        classId: row.classId,
        kind: row.kind,
        value: row.value,
        source: row.source,
        firstSeenOn: row.firstSeenOn,
        lastSeenOn: row.lastSeenOn,
        validFrom: row.validFrom,
        validTo: now,
        knownFrom: now,
        recordedBy: by,
      },
    });
    return true;
  });
}

/* ------------------------------------ histórico ------------------------------------ */

export async function fundHistory(fundId: string) {
  const [fund, versions, classes] = await Promise.all([
    prisma.fund.findUnique({ where: { id: fundId }, select: { createdBy: true } }),
    prisma.fundVersion.findMany({
      where: { fundId },
      orderBy: [{ knownFrom: 'desc' }, { validFrom: 'desc' }],
    }),
    prisma.fundClassVersion.findMany({
      where: { fundClass: { fundId } },
      orderBy: [{ knownFrom: 'desc' }, { validFrom: 'desc' }],
    }),
  ]);
  const wanted = [
    ...new Set(
      [...versions, ...classes].map((v) => v.recordedBy).filter((v): v is string => Boolean(v)),
    ),
  ];
  const users = wanted.length
    ? await prisma.user.findMany({
        where: { id: { in: wanted } },
        select: { id: true, name: true },
      })
    : [];
  return {
    exists: fund !== null,
    versions,
    classes,
    people: new Map(users.map((u) => [u.id, u.name])),
  };
}

/** O nome do fundo e o da subclasse, para o rótulo de um pedido de aprovação. */
export async function classLabel(classId: string) {
  const row = await prisma.fundClass.findUnique({
    where: { id: classId },
    select: {
      fundId: true,
      versions: { where: { knownTo: null }, orderBy: { validFrom: 'desc' }, take: 1 },
      fund: {
        select: { versions: { where: { knownTo: null }, orderBy: { validFrom: 'desc' }, take: 1 } },
      },
    },
  });
  if (!row) return null;
  return {
    fundId: row.fundId,
    className: row.versions[0]?.name ?? '—',
    fundName: row.fund.versions[0]?.name ?? '—',
  };
}
