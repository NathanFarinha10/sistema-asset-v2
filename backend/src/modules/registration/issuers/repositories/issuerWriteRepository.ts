import type { Prisma } from '@prisma/client';

import { planRecordFact, type BitemporalRow } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';
import { closeWorkItems } from '@shared/database/workQueue';

import type { FieldSource, IssuerFields } from '../utils/issuerEdit';

/**
 * A escrita de emissores e grupos econômicos. Versão de emissor e de grupo são bitemporais
 * (ADR 0004): editar fecha o conhecimento da linha antiga e abre a nova. Nada se apaga.
 */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

const dayOf = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);
const toDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);

interface IssuerData extends IssuerFields {
  fieldSources: Record<string, FieldSource>;
  recordedBy: string | null;
}

type IssuerVersionRow = Prisma.IssuerVersionGetPayload<object>;

const toRow = (v: IssuerVersionRow): BitemporalRow<IssuerData> => ({
  rowId: v.id,
  entityId: v.issuerId,
  data: {
    name: v.name,
    nameSource: v.nameSource,
    houseFundId: v.houseFundId,
    groupId: v.groupId,
    sectorNodeId: v.sectorNodeId,
    publicRating: v.publicRating,
    ratingAgency: v.ratingAgency,
    ratingDate: dayOf(v.ratingDate),
    fieldSources: (v.fieldSources ?? {}) as Record<string, FieldSource>,
    recordedBy: v.recordedBy,
  },
  validFrom: v.validFrom,
  validTo: v.validTo,
  knownFrom: v.knownFrom,
  knownTo: v.knownTo,
});

const versionCreate = (
  issuerId: string,
  row: Omit<BitemporalRow<IssuerData>, 'rowId' | 'entityId'>,
) => ({
  issuerId,
  name: row.data.name,
  nameSource: row.data.nameSource,
  houseFundId: row.data.houseFundId,
  groupId: row.data.groupId,
  sectorNodeId: row.data.sectorNodeId,
  publicRating: row.data.publicRating,
  ratingAgency: row.data.ratingAgency,
  ratingDate: toDate(row.data.ratingDate),
  fieldSources: toJson(row.data.fieldSources),
  recordedBy: row.data.recordedBy,
  validFrom: row.validFrom,
  validTo: row.validTo,
  knownFrom: row.knownFrom,
  knownTo: row.knownTo,
});

export async function knownVersions(issuerId: string) {
  const rows = await prisma.issuerVersion.findMany({
    where: { issuerId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map(toRow);
}

export async function issuerIdByCnpj(cnpj: string) {
  return (await prisma.issuer.findUnique({ where: { cnpj }, select: { id: true } }))?.id ?? null;
}

export async function createIssuer(params: {
  cnpj: string;
  fields: IssuerFields;
  fieldSources: Record<string, FieldSource>;
  by: string | null;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    const issuer = await tx.issuer.create({
      data: { cnpj: params.cnpj, createdBy: params.by },
      select: { id: true },
    });
    await tx.issuerVersion.create({
      data: versionCreate(issuer.id, {
        data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
        validFrom: params.now,
        validTo: null,
        knownFrom: params.now,
        knownTo: null,
      }),
    });
    return issuer.id;
  });
}

/** Grava a edição como fato novo e, se o emissor ganhou nome, fecha a pendência da fila. */
export async function recordVersion(params: {
  issuerId: string;
  known: BitemporalRow<IssuerData>[];
  fields: IssuerFields;
  fieldSources: Record<string, FieldSource>;
  validFrom: Date;
  validTo: Date | null;
  named: boolean;
  by: string | null;
  now: Date;
}) {
  const plan = planRecordFact(params.known, {
    entityId: params.issuerId,
    data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
    validFrom: params.validFrom,
    validTo: params.validTo,
    knownAt: params.now,
  });
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.issuerVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.issuerVersion.createMany({
      data: plan.insert.map((row) => versionCreate(params.issuerId, row)),
    });
    if (params.named) {
      await closeWorkItems(tx, {
        origin: 'cadastro',
        subjectId: params.issuerId,
        kinds: ['emissor_sem_nome'],
        status: 'RESOLVED',
        comment: 'O emissor ganhou nome no Cadastro.',
        actorId: params.by,
        now: params.now,
      });
    }
  });
}

export async function history(issuerId: string) {
  const versions = await prisma.issuerVersion.findMany({
    where: { issuerId },
    orderBy: [{ knownFrom: 'desc' }, { validFrom: 'desc' }],
  });
  const [people, groups, sectors] = await Promise.all([
    userNames(versions.map((v) => v.recordedBy)),
    groupNames(versions.map((v) => v.groupId)),
    sectorNames(versions.map((v) => v.sectorNodeId)),
  ]);
  return { versions, people, groups, sectors };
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

/** Quem criou o emissor (nulo = veio da carga) e quantos papéis vigentes apontam para ele. */
export async function issuerUsage(issuerId: string) {
  const issuer = await prisma.issuer.findUnique({
    where: { id: issuerId },
    select: { cnpj: true, createdBy: true },
  });
  if (!issuer) return null;
  const instruments = await prisma.instrumentVersion.count({
    where: { issuerCnpj: issuer.cnpj, knownTo: null, validTo: null },
  });
  return { manual: issuer.createdBy !== null, instruments };
}

/** Encerra o emissor agora: deixa de valer, e o que foi continua consultável. */
export async function endIssuer(issuerId: string, by: string | null, now: Date) {
  await prisma.$transaction(async (tx) => {
    for (const row of await tx.issuerVersion.findMany({
      where: { issuerId, knownTo: null, validTo: null },
    })) {
      await tx.issuerVersion.update({ where: { id: row.id }, data: { knownTo: now } });
      if (row.validFrom.getTime() < now.getTime()) {
        await tx.issuerVersion.create({
          data: versionCreate(issuerId, {
            ...toRow(row),
            validTo: now,
            knownFrom: now,
            knownTo: null,
          }),
        });
      }
    }
    await closeWorkItems(tx, {
      origin: 'cadastro',
      subjectId: issuerId,
      status: 'CANCELED',
      comment: 'O emissor foi encerrado.',
      actorId: by,
      now,
    });
  });
}
/* ------------------------------------ setores ------------------------------------ */

/** Os setores vigentes: os nós do eixo `setor` das Classificações. */
export async function sectors() {
  const rows = await prisma.taxonomyNodeVersion.findMany({
    where: { knownTo: null, validTo: null, node: { axis: 'setor' } },
    select: { nodeId: true, name: true, sortOrder: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  return rows.map((r) => ({ id: r.nodeId, name: r.name }));
}

export async function sectorNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.taxonomyNodeVersion.findMany({
    where: { nodeId: { in: wanted }, knownTo: null },
    orderBy: { validFrom: 'asc' },
    select: { nodeId: true, name: true },
  });
  return new Map(rows.map((r) => [r.nodeId, r.name]));
}

export async function sectorExists(id: string) {
  return (
    (await prisma.taxonomyNodeVersion.count({
      where: { nodeId: id, knownTo: null, validTo: null, node: { axis: 'setor' } },
    })) > 0
  );
}

/* ------------------------------------ grupos ------------------------------------ */

interface GroupData {
  name: string;
  notes: string | null;
  recordedBy: string | null;
}

type GroupVersionRow = Prisma.EconomicGroupVersionGetPayload<object>;

const toGroupRow = (v: GroupVersionRow): BitemporalRow<GroupData> => ({
  rowId: v.id,
  entityId: v.groupId,
  data: { name: v.name, notes: v.notes, recordedBy: v.recordedBy },
  validFrom: v.validFrom,
  validTo: v.validTo,
  knownFrom: v.knownFrom,
  knownTo: v.knownTo,
});

const groupCreate = (
  groupId: string,
  row: Omit<BitemporalRow<GroupData>, 'rowId' | 'entityId'>,
) => ({
  groupId,
  name: row.data.name,
  notes: row.data.notes,
  recordedBy: row.data.recordedBy,
  validFrom: row.validFrom,
  validTo: row.validTo,
  knownFrom: row.knownFrom,
  knownTo: row.knownTo,
});

/** Os grupos vigentes, com os emissores de cada um. */
export async function groups() {
  const [versions, members] = await Promise.all([
    prisma.economicGroupVersion.findMany({
      where: { knownTo: null, validTo: null },
      orderBy: { name: 'asc' },
    }),
    prisma.issuerVersion.findMany({
      where: { knownTo: null, validTo: null, groupId: { not: null } },
      select: { groupId: true, issuerId: true, name: true, issuer: { select: { cnpj: true } } },
    }),
  ]);
  return versions.map((v) => ({
    id: v.groupId,
    name: v.name,
    notes: v.notes,
    since: v.validFrom,
    members: members
      .filter((m) => m.groupId === v.groupId)
      .map((m) => ({ id: m.issuerId, name: m.name, cnpj: m.issuer.cnpj })),
  }));
}

export async function groupNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.economicGroupVersion.findMany({
    where: { groupId: { in: wanted }, knownTo: null },
    orderBy: { validFrom: 'asc' },
    select: { groupId: true, name: true },
  });
  return new Map(rows.map((r) => [r.groupId, r.name]));
}

export async function knownGroupVersions(groupId: string) {
  const rows = await prisma.economicGroupVersion.findMany({
    where: { groupId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map(toGroupRow);
}

/** O grupo vigente com esse nome (sem diferenciar caixa), para não criar dois iguais. */
export async function groupByName(name: string) {
  const row = await prisma.economicGroupVersion.findFirst({
    where: { knownTo: null, validTo: null, name: { equals: name, mode: 'insensitive' } },
    select: { groupId: true },
  });
  return row?.groupId ?? null;
}

export async function createGroup(params: {
  name: string;
  notes: string | null;
  by: string | null;
  now: Date;
}) {
  const group = await prisma.economicGroup.create({
    data: {
      createdBy: params.by,
      versions: {
        create: {
          name: params.name,
          notes: params.notes,
          validFrom: params.now,
          knownFrom: params.now,
          recordedBy: params.by,
        },
      },
    },
    select: { id: true },
  });
  return group.id;
}

export async function recordGroupVersion(params: {
  groupId: string;
  known: BitemporalRow<GroupData>[];
  name: string;
  notes: string | null;
  validTo: Date | null;
  by: string | null;
  now: Date;
}) {
  const plan = planRecordFact(params.known, {
    entityId: params.groupId,
    data: { name: params.name, notes: params.notes, recordedBy: params.by },
    validFrom: params.now,
    validTo: params.validTo,
    knownAt: params.now,
  });
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.economicGroupVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.economicGroupVersion.createMany({
      data: plan.insert.map((row) => groupCreate(params.groupId, row)),
    });
  });
}

/** Quantos emissores estão no grupo hoje. */
export async function groupMemberCount(groupId: string) {
  return prisma.issuerVersion.count({ where: { groupId, knownTo: null, validTo: null } });
}

/** Encerra o grupo agora: ele deixa de valer, e o que foi continua consultável. */
export async function endGroup(groupId: string, by: string | null, now: Date) {
  await prisma.$transaction(async (tx) => {
    for (const row of await tx.economicGroupVersion.findMany({
      where: { groupId, knownTo: null, validTo: null },
    })) {
      await tx.economicGroupVersion.update({ where: { id: row.id }, data: { knownTo: now } });
      await tx.economicGroupVersion.create({
        data: groupCreate(groupId, {
          ...toGroupRow(row),
          data: { name: row.name, notes: row.notes, recordedBy: by },
          validTo: now,
          knownFrom: now,
          knownTo: null,
        }),
      });
    }
  });
}
