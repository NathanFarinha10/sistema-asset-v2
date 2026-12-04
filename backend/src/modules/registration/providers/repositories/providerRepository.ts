import type { Prisma } from '@prisma/client';

import { planRecordFact, type BitemporalRow } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

import type {
  FieldSource,
  FundProviderLine,
  ProviderFields,
  ProviderStatus,
} from '../utils/providerRules';

/**
 * Prestadores: a identidade (o CNPJ), a ficha bitemporal (ADR 0004), os contatos e os contratos com
 * vigência e os documentos. Quem o prestador atende sai dos fundos, lidos aqui pelo próprio Prisma
 * (um módulo não importa o outro). Nada se apaga.
 */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const toDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);
export const dayOf = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

export interface ProviderData extends ProviderFields {
  fieldSources: Record<string, FieldSource>;
  recordedBy: string | null;
}

type VersionRow = Prisma.ProviderProfileVersionGetPayload<object>;

const toFields = (v: VersionRow): ProviderFields => ({
  name: v.name,
  legalName: v.legalName,
  cvmCode: v.cvmCode,
  anbimaCode: v.anbimaCode,
  status: v.status as ProviderStatus,
  website: v.website,
  email: v.email,
  phone: v.phone,
  addressLine: v.addressLine,
  city: v.city,
  state: v.state,
  zip: v.zip,
  notes: v.notes,
});

const toRow = (v: VersionRow): BitemporalRow<ProviderData> => ({
  rowId: v.id,
  entityId: v.providerId,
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
  providerId: string,
  row: Omit<BitemporalRow<ProviderData>, 'rowId' | 'entityId'>,
) => ({
  providerId,
  name: row.data.name,
  legalName: row.data.legalName,
  cvmCode: row.data.cvmCode,
  anbimaCode: row.data.anbimaCode,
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

/* ------------------------------------ a identidade ------------------------------------ */

export async function findProvider(cnpj: string) {
  return prisma.provider.findUnique({ where: { cnpj } });
}

export async function registeredProviders() {
  return prisma.provider.findMany({ select: { id: true, cnpj: true } });
}

/** A linha do prestador nasce na primeira escrita sobre o CNPJ; as seguintes a reencontram. */
export async function ensureProvider(cnpj: string, by: string | null) {
  return prisma.provider.upsert({
    where: { cnpj },
    create: { cnpj, createdBy: by },
    update: {},
  });
}

/* ------------------------------------ a ficha ------------------------------------ */

/** As fichas vigentes de todos os prestadores, pelo id. */
export async function currentProfiles() {
  const rows = await prisma.providerProfileVersion.findMany({
    where: { knownTo: null, validTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return new Map(rows.map((v) => [v.providerId, toFields(v)]));
}

export async function knownVersions(providerId: string) {
  const rows = await prisma.providerProfileVersion.findMany({
    where: { providerId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map(toRow);
}

/** Grava a edição como fato novo: fecha o conhecimento da versão anterior e abre a nova. */
export async function recordProfile(params: {
  providerId: string;
  known: BitemporalRow<ProviderData>[];
  fields: ProviderFields;
  fieldSources: Record<string, FieldSource>;
  validFrom: Date;
  validTo: Date | null;
  by: string | null;
  now: Date;
}) {
  const plan = planRecordFact(params.known, {
    entityId: params.providerId,
    data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
    validFrom: params.validFrom,
    validTo: params.validTo,
    knownAt: params.now,
  });
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.providerProfileVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.providerProfileVersion.createMany({
      data: plan.insert.map((row) => versionCreate(params.providerId, row)),
    });
  });
}

/**
 * O prestador novo: a identidade e a primeira versão da ficha, na mesma transação. Quem chega
 * primeiro vence; o CNPJ que já tem linha volta como `null`.
 */
export async function createProvider(params: {
  cnpj: string;
  fields: ProviderFields;
  fieldSources: Record<string, FieldSource>;
  by: string | null;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    if (await tx.provider.findUnique({ where: { cnpj: params.cnpj } })) return null;
    const provider = await tx.provider.create({
      data: { cnpj: params.cnpj, createdBy: params.by },
    });
    await tx.providerProfileVersion.create({
      data: versionCreate(provider.id, {
        data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
        validFrom: params.now,
        validTo: null,
        knownFrom: params.now,
        knownTo: null,
      }),
    });
    return provider;
  });
}

export async function history(providerId: string) {
  return prisma.providerProfileVersion.findMany({
    where: { providerId },
    orderBy: [{ knownFrom: 'desc' }, { validFrom: 'desc' }],
  });
}

/* ------------------------------------ contatos ------------------------------------ */

export async function contactsOf(providerId: string) {
  return prisma.providerContact.findMany({
    where: { providerId },
    orderBy: [{ validTo: { sort: 'desc', nulls: 'first' } }, { validFrom: 'desc' }],
  });
}

export async function findContact(id: string) {
  return prisma.providerContact.findUnique({ where: { id } });
}

export async function createContact(data: {
  providerId: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  validFrom: string;
  createdBy: string | null;
}) {
  const created = await prisma.providerContact.create({
    data: { ...data, validFrom: new Date(`${data.validFrom}T00:00:00.000Z`) },
    select: { id: true },
  });
  return created.id;
}

export async function endContact(id: string, until: string, by: string | null, now: Date) {
  await prisma.providerContact.update({
    where: { id },
    data: { validTo: new Date(`${until}T00:00:00.000Z`), endedBy: by, endedAt: now },
  });
}

/* ------------------------------------ contratos ------------------------------------ */

export async function contractsOf(providerId: string) {
  return prisma.providerContract.findMany({
    where: { providerId },
    orderBy: [{ validFrom: 'desc' }, { createdAt: 'desc' }],
  });
}

/** Os contratos de todos os prestadores, só o que a lista precisa para contar os vigentes. */
export async function allContractDates() {
  return prisma.providerContract.findMany({
    select: { providerId: true, validFrom: true, validTo: true, terminatedOn: true },
  });
}

export async function findContract(id: string) {
  return prisma.providerContract.findUnique({ where: { id } });
}

export async function createContract(data: {
  providerId: string;
  role: string;
  fundId: string | null;
  reference: string;
  validFrom: string;
  validTo: string | null;
  noticeDays: number | null;
  serviceLevel: string | null;
  notes: string | null;
  createdBy: string | null;
}) {
  const created = await prisma.providerContract.create({
    data: {
      ...data,
      validFrom: new Date(`${data.validFrom}T00:00:00.000Z`),
      validTo: toDate(data.validTo),
    },
    select: { id: true },
  });
  return created.id;
}

export async function terminateContract(
  id: string,
  on: string,
  reason: string,
  by: string | null,
  now: Date,
) {
  await prisma.providerContract.update({
    where: { id },
    data: {
      terminatedOn: new Date(`${on}T00:00:00.000Z`),
      terminationReason: reason,
      terminatedBy: by,
      terminatedAt: now,
    },
  });
}

/* ------------------------------------ documentos ------------------------------------ */

export async function documentsOf(providerId: string) {
  return prisma.providerDocument.findMany({
    where: { providerId },
    orderBy: [{ refDate: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function findDocument(id: string) {
  return prisma.providerDocument.findUnique({ where: { id } });
}

export async function createDocument(data: Prisma.ProviderDocumentUncheckedCreateInput) {
  const created = await prisma.providerDocument.create({ data, select: { id: true } });
  return created.id;
}

export async function withdrawDocument(id: string, by: string | null, reason: string, now: Date) {
  await prisma.providerDocument.update({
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

/** O fundo existe? Devolve o nome vigente, para o contrato de um fundo só. */
export async function fundName(fundId: string) {
  const version = await prisma.fundVersion.findFirst({
    where: { fundId, knownTo: null, validTo: null },
    select: { name: true },
  });
  return version?.name ?? null;
}

/** O nome vigente de cada fundo, pelo id. */
export async function fundNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = await prisma.fundVersion.findMany({
    where: { fundId: { in: ids }, knownTo: null, validTo: null },
    select: { fundId: true, name: true },
  });
  return new Map(rows.map((r) => [r.fundId, r.name]));
}

/**
 * O que cada fundo vigente guarda de prestador: os seis da ficha (CNPJ e nome) e os outros
 * prestadores com vigência aberta. É leitura: o prestador do fundo se edita na ficha do fundo.
 */
export async function fundProviderLines(): Promise<FundProviderLine[]> {
  const [versions, extras] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { knownTo: null, validTo: null },
      select: {
        fundId: true,
        name: true,
        administratorCnpj: true,
        administratorName: true,
        custodianCnpj: true,
        custodianName: true,
        auditorCnpj: true,
        auditorName: true,
        registrarCnpj: true,
        registrarName: true,
        distributorCnpj: true,
        distributorName: true,
        ratingAgencyCnpj: true,
        ratingAgencyName: true,
      },
      orderBy: { name: 'asc' },
    }),
    prisma.fundExtraProvider.findMany({
      where: { validTo: null },
      select: { fundId: true, role: true, cnpj: true, name: true },
    }),
  ]);
  return versions.map((v) => ({
    fundId: v.fundId,
    fundName: v.name,
    fixed: [
      { role: 'administrador', cnpj: v.administratorCnpj, name: v.administratorName },
      { role: 'custodiante', cnpj: v.custodianCnpj, name: v.custodianName },
      { role: 'auditor', cnpj: v.auditorCnpj, name: v.auditorName },
      { role: 'escriturador', cnpj: v.registrarCnpj, name: v.registrarName },
      { role: 'distribuidor', cnpj: v.distributorCnpj, name: v.distributorName },
      { role: 'agencia_rating', cnpj: v.ratingAgencyCnpj, name: v.ratingAgencyName },
    ],
    extras: extras
      .filter((e) => e.fundId === v.fundId)
      .map((e) => ({ role: e.role, cnpj: e.cnpj, name: e.name })),
  }));
}
