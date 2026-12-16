import type { Prisma } from '@prisma/client';

import { planRecordFact, type BitemporalRow } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

import type { CvmCategory, FieldSource, ManagerFields, ManagerStatus } from '../utils/managerRules';

/**
 * Gestoras: a ficha bitemporal (ADR 0004), os responsáveis com vigência e os documentos. A
 * identidade é a unidade da organização (`org_units`, tipo `gestora`); lê o cadastro de fundos
 * pelo próprio Prisma, sem importar o módulo dele. Nada se apaga.
 */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const dayOf = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);
const toDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);

export interface ManagerData extends ManagerFields {
  fieldSources: Record<string, FieldSource>;
  recordedBy: string | null;
}

type VersionRow = Prisma.ManagerProfileVersionGetPayload<object>;

const toFields = (v: VersionRow): ManagerFields => ({
  legalName: v.legalName,
  cvmCode: v.cvmCode,
  anbimaCode: v.anbimaCode,
  cvmCategory: v.cvmCategory as CvmCategory | null,
  authorizationRef: v.authorizationRef,
  authorizationDate: dayOf(v.authorizationDate),
  startedOn: dayOf(v.startedOn),
  status: v.status as ManagerStatus,
  website: v.website,
  email: v.email,
  phone: v.phone,
  addressLine: v.addressLine,
  city: v.city,
  state: v.state,
  zip: v.zip,
  notes: v.notes,
});

const toRow = (v: VersionRow): BitemporalRow<ManagerData> => ({
  rowId: v.id,
  entityId: v.unitId,
  data: {
    ...toFields(v),
    fieldSources: (v.fieldSources ?? {}) as Record<string, FieldSource>,
    recordedBy: v.recordedBy,
  },
  validFrom: v.validFrom,
  validTo: v.validTo,
  knownFrom: v.knownFrom,
  knownTo: v.knownTo,
});

const versionCreate = (
  unitId: string,
  row: Omit<BitemporalRow<ManagerData>, 'rowId' | 'entityId'>,
) => ({
  unitId,
  legalName: row.data.legalName,
  cvmCode: row.data.cvmCode,
  anbimaCode: row.data.anbimaCode,
  cvmCategory: row.data.cvmCategory,
  authorizationRef: row.data.authorizationRef,
  authorizationDate: toDate(row.data.authorizationDate),
  startedOn: toDate(row.data.startedOn),
  status: row.data.status,
  website: row.data.website,
  email: row.data.email,
  phone: row.data.phone,
  addressLine: row.data.addressLine,
  city: row.data.city,
  state: row.data.state,
  zip: row.data.zip,
  notes: row.data.notes,
  fieldSources: toJson(row.data.fieldSources),
  recordedBy: row.data.recordedBy,
  validFrom: row.validFrom,
  validTo: row.validTo,
  knownFrom: row.knownFrom,
  knownTo: row.knownTo,
});

/* ------------------------------------ a gestora ------------------------------------ */

/** Nome e CNPJ vigentes da unidade (a organização é a dona dos dois). */
const currentUnitVersion = {
  where: { knownTo: null, validTo: null },
  orderBy: { validFrom: 'desc' as const },
  take: 1,
  select: { name: true, cnpj: true, validFrom: true },
};

/** As gestoras da organização, com o nome e o CNPJ de hoje. */
export async function managerUnits() {
  const units = await prisma.orgUnit.findMany({
    where: { kind: 'gestora' },
    include: { versions: currentUnitVersion },
    orderBy: { slug: 'asc' },
  });
  return units
    .filter((u) => u.versions.length > 0)
    .map((u) => ({
      id: u.id,
      slug: u.slug,
      name: u.versions[0].name,
      cnpj: u.versions[0].cnpj,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export async function findManagerUnit(id: string) {
  const unit = await prisma.orgUnit.findFirst({
    where: { id, kind: 'gestora' },
    include: { versions: currentUnitVersion },
  });
  if (!unit || unit.versions.length === 0) return null;
  return {
    id: unit.id,
    slug: unit.slug,
    name: unit.versions[0].name,
    cnpj: unit.versions[0].cnpj,
    since: unit.versions[0].validFrom,
  };
}

/** As fichas vigentes de todas as gestoras, pelo id da unidade. */
export async function currentProfiles() {
  const rows = await prisma.managerProfileVersion.findMany({
    where: { knownTo: null, validTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return new Map(rows.map((v) => [v.unitId, toFields(v)]));
}

export async function knownVersions(unitId: string) {
  const rows = await prisma.managerProfileVersion.findMany({
    where: { unitId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map(toRow);
}

/** Grava a edição como fato novo: fecha o conhecimento da versão anterior e abre a nova. */
export async function recordProfile(params: {
  unitId: string;
  known: BitemporalRow<ManagerData>[];
  fields: ManagerFields;
  fieldSources: Record<string, FieldSource>;
  validFrom: Date;
  validTo: Date | null;
  by: string | null;
  now: Date;
}) {
  const plan = planRecordFact(params.known, {
    entityId: params.unitId,
    data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
    validFrom: params.validFrom,
    validTo: params.validTo,
    knownAt: params.now,
  });
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.managerProfileVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.managerProfileVersion.createMany({
      data: plan.insert.map((row) => versionCreate(params.unitId, row)),
    });
  });
}

export async function history(unitId: string) {
  return prisma.managerProfileVersion.findMany({
    where: { unitId },
    orderBy: [{ knownFrom: 'desc' }, { validFrom: 'desc' }],
  });
}

/* ------------------------------------ responsáveis ------------------------------------ */

export async function officersOf(unitId: string) {
  return prisma.managerOfficer.findMany({
    where: { unitId },
    orderBy: [{ validTo: { sort: 'desc', nulls: 'first' } }, { validFrom: 'desc' }],
  });
}

/** Os cargos vigentes de cada gestora, para a lista e as pendências. */
export async function openOfficers() {
  return prisma.managerOfficer.findMany({
    where: { validTo: null },
    select: { unitId: true, role: true, name: true },
  });
}

export async function findOfficer(id: string) {
  return prisma.managerOfficer.findUnique({ where: { id } });
}

export async function createOfficer(data: {
  unitId: string;
  role: string;
  name: string;
  email: string | null;
  phone: string | null;
  validFrom: string;
  createdBy: string | null;
}) {
  const created = await prisma.managerOfficer.create({
    data: { ...data, validFrom: new Date(`${data.validFrom}T00:00:00.000Z`) },
    select: { id: true },
  });
  return created.id;
}

export async function endOfficer(id: string, until: string, by: string | null, now: Date) {
  await prisma.managerOfficer.update({
    where: { id },
    data: { validTo: new Date(`${until}T00:00:00.000Z`), endedBy: by, endedAt: now },
  });
}

/* ------------------------------------ documentos ------------------------------------ */

export async function documentsOf(unitId: string) {
  return prisma.managerDocument.findMany({
    where: { unitId },
    orderBy: [{ refDate: 'desc' }, { createdAt: 'desc' }],
  });
}

/** A validade dos documentos vigentes (não retirados) de cada gestora. */
export async function activeDocumentValidities() {
  return prisma.managerDocument.findMany({
    where: { withdrawnAt: null },
    select: { unitId: true, validTo: true },
  });
}

export async function findDocument(id: string) {
  return prisma.managerDocument.findUnique({ where: { id } });
}

export async function createDocument(data: Prisma.ManagerDocumentUncheckedCreateInput) {
  const created = await prisma.managerDocument.create({ data, select: { id: true } });
  return created.id;
}

export async function withdrawDocument(id: string, by: string | null, reason: string, now: Date) {
  await prisma.managerDocument.update({
    where: { id },
    data: { withdrawnAt: now, withdrawnBy: by, withdrawReason: reason },
  });
}

/* ------------------------------ o resto do cadastro ------------------------------ */

export async function userNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.user.findMany({
    where: { id: { in: wanted } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((r) => [r.id, r.name]));
}

/**
 * Os fundos vigentes que têm esta gestora (pelo CNPJ), com as subclasses ativas de cada um. É leitura:
 * a gestora do fundo se edita na ficha do fundo.
 */
export async function fundsOfManagers(cnpjs: string[]) {
  if (cnpjs.length === 0) return [];
  const versions = await prisma.fundVersion.findMany({
    where: { knownTo: null, validTo: null, managerCnpj: { in: cnpjs } },
    select: {
      fundId: true,
      name: true,
      managerCnpj: true,
      anbimaTypeCode: true,
      fund: { select: { cnpj: true } },
    },
    orderBy: { name: 'asc' },
  });
  const classes = await prisma.fundClassVersion.findMany({
    where: {
      knownTo: null,
      validTo: null,
      fundClass: { fundId: { in: versions.map((v) => v.fundId) } },
    },
    select: { classId: true, fundClass: { select: { fundId: true } } },
  });
  const classCount = new Map<string, number>();
  for (const c of classes) {
    classCount.set(c.fundClass.fundId, (classCount.get(c.fundClass.fundId) ?? 0) + 1);
  }
  return versions.map((v) => ({
    id: v.fundId,
    name: v.name,
    cnpj: v.fund.cnpj,
    managerCnpj: v.managerCnpj,
    anbimaTypeCode: v.anbimaTypeCode,
    activeClasses: classCount.get(v.fundId) ?? 0,
  }));
}
