import type { Prisma } from '@prisma/client';

import { planRecordFact, type BitemporalRow } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

import type { FieldSource, KycStatus, PersonFields, RiskLevel } from '../utils/personRules';

/**
 * Pessoas: a identidade, a versão bitemporal (ADR 0004), os papéis com vigência e os
 * documentos. Lê fundos e emissores pelo próprio repositório, sem importar os módulos deles.
 * Nada se apaga.
 */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const dayOf = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);
const toDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);

export interface PersonData extends PersonFields {
  fieldSources: Record<string, FieldSource>;
  recordedBy: string | null;
}

type VersionRow = Prisma.PersonVersionGetPayload<object>;

const toFields = (v: VersionRow): PersonFields => ({
  name: v.name,
  tradeName: v.tradeName,
  email: v.email,
  phone: v.phone,
  notes: v.notes,
  kycStatus: v.kycStatus as KycStatus,
  kycDate: dayOf(v.kycDate),
  kycValidUntil: dayOf(v.kycValidUntil),
  riskLevel: v.riskLevel as RiskLevel | null,
  pep: v.pep,
});

const toRow = (v: VersionRow): BitemporalRow<PersonData> => ({
  rowId: v.id,
  entityId: v.personId,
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
  personId: string,
  row: Omit<BitemporalRow<PersonData>, 'rowId' | 'entityId'>,
) => ({
  personId,
  name: row.data.name,
  tradeName: row.data.tradeName,
  email: row.data.email,
  phone: row.data.phone,
  notes: row.data.notes,
  kycStatus: row.data.kycStatus,
  kycDate: toDate(row.data.kycDate),
  kycValidUntil: toDate(row.data.kycValidUntil),
  riskLevel: row.data.riskLevel,
  pep: row.data.pep,
  fieldSources: toJson(row.data.fieldSources),
  recordedBy: row.data.recordedBy,
  validFrom: row.validFrom,
  validTo: row.validTo,
  knownFrom: row.knownFrom,
  knownTo: row.knownTo,
});

/** As pessoas vigentes, com a versão e os papéis abertos. */
export async function currentPeople() {
  const versions = await prisma.personVersion.findMany({
    where: { knownTo: null, validTo: null },
    include: { person: { select: { kind: true, document: true, createdBy: true } } },
    orderBy: { name: 'asc' },
  });
  const roles = await prisma.personRole.findMany({
    where: { validTo: null },
    select: { personId: true, role: true },
  });
  const byPerson = new Map<string, string[]>();
  for (const r of roles) byPerson.set(r.personId, [...(byPerson.get(r.personId) ?? []), r.role]);
  return versions.map((v) => ({
    id: v.personId,
    kind: v.person.kind,
    document: v.person.document,
    fields: toFields(v),
    openRoles: byPerson.get(v.personId) ?? [],
  }));
}

export async function findPerson(id: string) {
  return prisma.person.findUnique({ where: { id } });
}

export async function personIdByDocument(document: string) {
  return (
    (await prisma.person.findUnique({ where: { document }, select: { id: true } }))?.id ?? null
  );
}

export async function knownVersions(personId: string) {
  const rows = await prisma.personVersion.findMany({
    where: { personId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map(toRow);
}

export async function createPerson(params: {
  kind: string;
  document: string | null;
  fields: PersonFields;
  fieldSources: Record<string, FieldSource>;
  by: string | null;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    const person = await tx.person.create({
      data: { kind: params.kind, document: params.document, createdBy: params.by },
      select: { id: true },
    });
    await tx.personVersion.create({
      data: versionCreate(person.id, {
        data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
        validFrom: params.now,
        validTo: null,
        knownFrom: params.now,
        knownTo: null,
      }),
    });
    return person.id;
  });
}

/** Grava a edição como fato novo; se o documento chegou agora, guarda na identidade. */
export async function recordVersion(params: {
  personId: string;
  known: BitemporalRow<PersonData>[];
  fields: PersonFields;
  fieldSources: Record<string, FieldSource>;
  validFrom: Date;
  validTo: Date | null;
  document?: string;
  by: string | null;
  now: Date;
}) {
  const plan = planRecordFact(params.known, {
    entityId: params.personId,
    data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
    validFrom: params.validFrom,
    validTo: params.validTo,
    knownAt: params.now,
  });
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.personVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.personVersion.createMany({
      data: plan.insert.map((row) => versionCreate(params.personId, row)),
    });
    if (params.document) {
      await tx.person.update({
        where: { id: params.personId },
        data: { document: params.document },
      });
    }
  });
}

/** Encerra a pessoa agora: deixa de valer, e o que foi continua consultável. */
export async function endPerson(personId: string, now: Date) {
  await prisma.$transaction(async (tx) => {
    for (const row of await tx.personVersion.findMany({
      where: { personId, knownTo: null, validTo: null },
    })) {
      await tx.personVersion.update({ where: { id: row.id }, data: { knownTo: now } });
      if (row.validFrom.getTime() < now.getTime()) {
        await tx.personVersion.create({
          data: versionCreate(personId, {
            ...toRow(row),
            validTo: now,
            knownFrom: now,
            knownTo: null,
          }),
        });
      }
    }
  });
}

export async function history(personId: string) {
  return prisma.personVersion.findMany({
    where: { personId },
    orderBy: [{ knownFrom: 'desc' }, { validFrom: 'desc' }],
  });
}

/* ------------------------------------ papéis ------------------------------------ */

export async function rolesOf(personId: string) {
  return prisma.personRole.findMany({
    where: { personId },
    orderBy: [{ validTo: { sort: 'desc', nulls: 'first' } }, { validFrom: 'desc' }],
  });
}

/** Quem é contato desta pessoa, hoje. */
export async function contactsOf(personId: string) {
  return prisma.personRole.findMany({
    where: { relatedPersonId: personId, role: 'contato', validTo: null },
    select: { id: true, personId: true, detail: true, validFrom: true },
  });
}

export async function findRole(id: string) {
  return prisma.personRole.findUnique({ where: { id } });
}

export async function createRole(data: {
  personId: string;
  role: string;
  detail: string | null;
  fundId: string | null;
  relatedPersonId: string | null;
  validFrom: string;
  classId: string | null;
  distributorId: string | null;
  accountRef: string | null;
  investorProfile: string | null;
  suitability: string | null;
  suitabilityDate: string | null;
  createdBy: string | null;
}) {
  const created = await prisma.personRole.create({
    data: {
      ...data,
      validFrom: new Date(`${data.validFrom}T00:00:00.000Z`),
      suitabilityDate: data.suitabilityDate
        ? new Date(`${data.suitabilityDate}T00:00:00.000Z`)
        : null,
    },
    select: { id: true },
  });
  return created.id;
}

export async function classOfFund(classId: string, fundId: string) {
  return (await prisma.fundClass.count({ where: { id: classId, fundId } })) > 0;
}

/** O nome vigente de cada subclasse. */
export async function classNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.fundClassVersion.findMany({
    where: { classId: { in: wanted }, knownTo: null },
    orderBy: { validFrom: 'asc' },
    select: { classId: true, name: true },
  });
  return new Map(rows.map((r) => [r.classId, r.name]));
}

/** As subclasses vigentes de cada fundo (para o formulário do papel de cotista). */
export async function fundClasses() {
  const rows = await prisma.fundClassVersion.findMany({
    where: { knownTo: null, validTo: null },
    orderBy: { validFrom: 'asc' },
    select: { classId: true, name: true, fundClass: { select: { fundId: true } } },
  });
  const latest = new Map(rows.map((r) => [r.classId, r]));
  return [...latest.values()].map((r) => ({
    id: r.classId,
    name: r.name,
    fundId: r.fundClass.fundId,
  }));
}

export async function endRole(id: string, until: string, by: string | null, now: Date) {
  await prisma.personRole.update({
    where: { id },
    data: { validTo: new Date(`${until}T00:00:00.000Z`), endedBy: by, endedAt: now },
  });
}

/* ------------------------------------ documentos ------------------------------------ */

export async function documentsOf(personId: string) {
  return prisma.personDocument.findMany({
    where: { personId },
    orderBy: [{ refDate: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function findDocument(id: string) {
  return prisma.personDocument.findUnique({ where: { id } });
}

export async function createDocument(data: Prisma.PersonDocumentUncheckedCreateInput) {
  const created = await prisma.personDocument.create({ data, select: { id: true } });
  return created.id;
}

export async function withdrawDocument(id: string, by: string | null, reason: string, now: Date) {
  await prisma.personDocument.update({
    where: { id },
    data: { withdrawnAt: now, withdrawnBy: by, withdrawReason: reason },
  });
}

/* ------------------------------ o resto do cadastro ------------------------------ */

/** Os nomes vigentes de pessoas (para "contato de" e "tem como contato"). */
export async function personNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.personVersion.findMany({
    where: { personId: { in: wanted }, knownTo: null },
    orderBy: { validFrom: 'asc' },
    select: { personId: true, name: true },
  });
  return new Map(rows.map((r) => [r.personId, r.name]));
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

/** Os fundos vigentes, para escolher e para dar nome ao papel. */
export async function funds() {
  const rows = await prisma.fundVersion.findMany({
    where: { knownTo: null, validTo: null },
    select: { fundId: true, name: true },
    orderBy: { name: 'asc' },
  });
  return rows.map((r) => ({ id: r.fundId, name: r.name }));
}

const PROVIDER_FIELDS = [
  ['managerCnpj', 'gestora'],
  ['administratorCnpj', 'administrador'],
  ['custodianCnpj', 'custodiante'],
  ['auditorCnpj', 'auditor'],
  ['registrarCnpj', 'escriturador'],
  ['distributorCnpj', 'distribuidor'],
] as const;

/**
 * Onde este CNPJ já aparece no cadastro: como emissor, como fundo da casa e como prestador de
 * um fundo. É leitura: o papel da pessoa não nasce daqui, só é mostrado ao lado.
 */
export async function registryLinks(cnpj: string) {
  const [issuer, fund, providers] = await Promise.all([
    prisma.issuerVersion.findFirst({
      where: { knownTo: null, validTo: null, issuer: { cnpj } },
      select: { issuerId: true, name: true },
    }),
    prisma.fundVersion.findFirst({
      where: { knownTo: null, validTo: null, fund: { cnpj } },
      select: { fundId: true, name: true },
    }),
    prisma.fundVersion.findMany({
      where: {
        knownTo: null,
        validTo: null,
        OR: PROVIDER_FIELDS.map(([field]) => ({ [field]: cnpj })),
      },
      orderBy: { name: 'asc' },
    }),
  ]);
  return {
    issuer: issuer ? { id: issuer.issuerId, name: issuer.name } : null,
    fund: fund ? { id: fund.fundId, name: fund.name } : null,
    providerOf: providers.map((v) => ({
      fundId: v.fundId,
      fundName: v.name,
      services: PROVIDER_FIELDS.filter(([field]) => v[field] === cnpj).map(([, label]) => label),
    })),
  };
}
