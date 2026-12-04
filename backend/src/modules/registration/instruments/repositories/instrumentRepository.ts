import type { UnionMemberRole, UnionProposalStatus } from '@prisma/client';

import { asOfWhere, type AsOf } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

import type { InitialLoadRows } from '../utils/loadRows';

/** Um instrumento como o cadastro o via numa data, com os identificadores daquela data. */
export interface InstrumentSnapshot {
  id: string;
  legacyId: string | null;
  name: string;
  category: string;
  mold: string;
  desk: string;
  issuerCnpj: string | null;
  notes: string | null;
  fieldSources: unknown;
  validFrom: Date;
  knownFrom: Date;
  identifiers: {
    kind: string;
    value: string;
    source: string;
    firstSeenOn: Date | null;
    lastSeenOn: Date | null;
  }[];
  /** Propostas de união em aberto em que o instrumento aparece. */
  pendingUnions: { proposalId: string; role: UnionMemberRole }[];
}

export interface UnionProposalSnapshot {
  id: string;
  reason: string;
  status: UnionProposalStatus;
  targetInstrumentId: string | null;
  createdAt: Date;
  members: { instrumentId: string; role: UnionMemberRole }[];
}

const versionSelect = {
  instrumentId: true,
  name: true,
  category: true,
  mold: true,
  desk: true,
  issuerCnpj: true,
  notes: true,
  fieldSources: true,
  validFrom: true,
  knownFrom: true,
} as const;

const identifierSelect = {
  instrumentId: true,
  kind: true,
  value: true,
  source: true,
  firstSeenOn: true,
  lastSeenOn: true,
} as const;

async function snapshots(asOf: AsOf, instrumentIds?: string[]): Promise<InstrumentSnapshot[]> {
  const byInstrument = instrumentIds ? { instrumentId: { in: instrumentIds } } : {};
  const [versions, identifiers, memberships, instruments] = await Promise.all([
    prisma.instrumentVersion.findMany({
      where: { ...asOfWhere(asOf), ...byInstrument },
      select: versionSelect,
    }),
    prisma.instrumentIdentifier.findMany({
      where: { ...asOfWhere(asOf), ...byInstrument },
      select: identifierSelect,
      orderBy: [{ kind: 'asc' }, { value: 'asc' }],
    }),
    prisma.instrumentUnionMember.findMany({
      where: { ...byInstrument, proposal: { status: 'PENDING' } },
      select: { instrumentId: true, proposalId: true, role: true },
    }),
    prisma.instrument.findMany({
      where: instrumentIds ? { id: { in: instrumentIds } } : {},
      select: { id: true, legacyId: true },
    }),
  ]);

  const legacyOf = new Map(instruments.map((i) => [i.id, i.legacyId]));
  const group = <T extends { instrumentId: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const row of rows) map.set(row.instrumentId, [...(map.get(row.instrumentId) ?? []), row]);
    return map;
  };
  const identifiersOf = group(identifiers);
  const membershipsOf = group(memberships);

  return versions.map((version) => ({
    id: version.instrumentId,
    legacyId: legacyOf.get(version.instrumentId) ?? null,
    name: version.name,
    category: version.category,
    mold: version.mold,
    desk: version.desk,
    issuerCnpj: version.issuerCnpj,
    notes: version.notes,
    fieldSources: version.fieldSources,
    validFrom: version.validFrom,
    knownFrom: version.knownFrom,
    identifiers: (identifiersOf.get(version.instrumentId) ?? []).map(
      ({ kind, value, source, firstSeenOn, lastSeenOn }) => ({
        kind,
        value,
        source,
        firstSeenOn,
        lastSeenOn,
      }),
    ),
    pendingUnions: (membershipsOf.get(version.instrumentId) ?? []).map(({ proposalId, role }) => ({
      proposalId,
      role,
    })),
  }));
}

/** Tamanho dos lotes de inserção: cabe com folga no limite de parâmetros do Postgres. */
const CHUNK = 500;

const chunks = <T>(items: T[]): T[][] =>
  Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, index) =>
    items.slice(index * CHUNK, (index + 1) * CHUNK),
  );

export interface InitialLoadCounts {
  instruments: number;
  versions: number;
  identifiers: number;
  proposals: number;
  members: number;
}

export const instrumentRepository = {
  /** Todos os instrumentos vigentes em `asOf.validAt`, como se sabia em `asOf.knownAt`. */
  listAsOf: (asOf: AsOf): Promise<InstrumentSnapshot[]> => snapshots(asOf),

  /** Um instrumento na data pedida; `null` se ele não valia ou ainda não era conhecido. */
  findAsOf: async (id: string, asOf: AsOf): Promise<InstrumentSnapshot | null> =>
    (await snapshots(asOf, [id]))[0] ?? null,

  /** O nome do emissor (pelo CNPJ) no cadastro de emissores, na data pedida. */
  issuerNameAsOf: async (cnpj: string, asOf: AsOf): Promise<string | null> => {
    const version = await prisma.issuerVersion.findFirst({
      where: { ...asOfWhere(asOf), issuer: { cnpj } },
      select: { name: true },
    });
    return version?.name ?? null;
  },

  /** Instrumentos pelo id, na data pedida (para nomear membros de uma proposta). */
  findManyAsOf: (ids: string[], asOf: AsOf): Promise<InstrumentSnapshot[]> => snapshots(asOf, ids),

  /** Propostas de união com os membros; filtra pela situação quando pedida. */
  listUnionProposals: (
    filter: { status?: UnionProposalStatus; instrumentId?: string } = {},
  ): Promise<UnionProposalSnapshot[]> =>
    prisma.instrumentUnionProposal.findMany({
      where: {
        ...(filter.status ? { status: filter.status } : {}),
        ...(filter.instrumentId
          ? { members: { some: { instrumentId: filter.instrumentId } } }
          : {}),
      },
      select: {
        id: true,
        reason: true,
        status: true,
        targetInstrumentId: true,
        createdAt: true,
        members: { select: { instrumentId: true, role: true } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    }),

  /** Quantos instrumentos já vieram do sistema anterior (a carga inicial já rodou?). */
  countLegacy: (): Promise<number> =>
    prisma.instrument.count({ where: { legacyId: { not: null } } }),

  /**
   * Grava a carga inicial inteira numa transação: ou entram todos os instrumentos, versões,
   * identificadores e propostas, ou nada entra.
   */
  applyInitialLoad: (rows: InitialLoadRows): Promise<InitialLoadCounts> =>
    prisma.$transaction(
      async (tx) => {
        const counts: InitialLoadCounts = {
          instruments: 0,
          versions: 0,
          identifiers: 0,
          proposals: 0,
          members: 0,
        };
        for (const data of chunks(rows.instruments)) {
          counts.instruments += (await tx.instrument.createMany({ data })).count;
        }
        for (const data of chunks(rows.versions)) {
          counts.versions += (await tx.instrumentVersion.createMany({ data })).count;
        }
        for (const data of chunks(rows.identifiers)) {
          counts.identifiers += (await tx.instrumentIdentifier.createMany({ data })).count;
        }
        for (const data of chunks(rows.proposals)) {
          counts.proposals += (await tx.instrumentUnionProposal.createMany({ data })).count;
        }
        for (const data of chunks(rows.members)) {
          counts.members += (await tx.instrumentUnionMember.createMany({ data })).count;
        }
        return counts;
      },
      { timeout: 120_000 },
    ),
};
