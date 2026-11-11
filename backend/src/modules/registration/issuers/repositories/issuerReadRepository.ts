import { asOfWhere, type AsOf } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

export interface IssuerSnapshot {
  id: string;
  cnpj: string;
  name: string | null;
  nameSource: string | null;
  houseFundId: string | null;
  /** O grupo econômico e o setor na data, com o nome de cada um. */
  group: { id: string; name: string } | null;
  sector: { id: string; name: string } | null;
  publicRating: string | null;
  ratingAgency: string | null;
  ratingDate: Date | null;
  fieldSources: unknown;
  validFrom: Date;
  knownFrom: Date;
  /** Instrumentos vigentes na data que apontam para este CNPJ de emissor. */
  instrumentCount: number;
}

async function snapshots(asOf: AsOf, issuerIds?: string[]): Promise<IssuerSnapshot[]> {
  const versions = await prisma.issuerVersion.findMany({
    where: { ...asOfWhere(asOf), ...(issuerIds ? { issuerId: { in: issuerIds } } : {}) },
    include: { issuer: { select: { cnpj: true } } },
  });
  const ids = <K extends 'groupId' | 'sectorNodeId'>(key: K) => [
    ...new Set(versions.map((v) => v[key]).filter((v): v is string => Boolean(v))),
  ];
  // O instrumento aponta para o emissor pelo CNPJ (instrument_versions.issuer_cnpj).
  const [counts, groups, sectors] = await Promise.all([
    prisma.instrumentVersion.groupBy({
      by: ['issuerCnpj'],
      where: { ...asOfWhere(asOf), issuerCnpj: { in: versions.map((v) => v.issuer.cnpj) } },
      _count: { _all: true },
    }),
    prisma.economicGroupVersion.findMany({
      where: { ...asOfWhere(asOf), groupId: { in: ids('groupId') } },
      select: { groupId: true, name: true },
    }),
    prisma.taxonomyNodeVersion.findMany({
      where: { ...asOfWhere(asOf), nodeId: { in: ids('sectorNodeId') } },
      select: { nodeId: true, name: true },
    }),
  ]);
  const countOf = new Map(counts.map((c) => [c.issuerCnpj, c._count._all]));
  const groupName = new Map(groups.map((g) => [g.groupId, g.name]));
  const sectorName = new Map(sectors.map((s) => [s.nodeId, s.name]));
  const named = (id: string | null, names: Map<string, string>) =>
    id ? { id, name: names.get(id) ?? '—' } : null;

  return versions.map((version) => ({
    id: version.issuerId,
    cnpj: version.issuer.cnpj,
    name: version.name,
    nameSource: version.nameSource,
    houseFundId: version.houseFundId,
    group: named(version.groupId, groupName),
    sector: named(version.sectorNodeId, sectorName),
    publicRating: version.publicRating,
    ratingAgency: version.ratingAgency,
    ratingDate: version.ratingDate,
    fieldSources: version.fieldSources,
    validFrom: version.validFrom,
    knownFrom: version.knownFrom,
    instrumentCount: countOf.get(version.issuer.cnpj) ?? 0,
  }));
}

export const issuerReadRepository = {
  listAsOf: (asOf: AsOf): Promise<IssuerSnapshot[]> => snapshots(asOf),
  findAsOf: async (id: string, asOf: AsOf): Promise<IssuerSnapshot | null> =>
    (await snapshots(asOf, [id]))[0] ?? null,
};
