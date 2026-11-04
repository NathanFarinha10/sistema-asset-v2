import { asOfWhere, type AsOf } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

export interface IssuerSnapshot {
  id: string;
  cnpj: string;
  name: string | null;
  nameSource: string | null;
  houseFundId: string | null;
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
  // O instrumento aponta para o emissor pelo CNPJ (instrument_versions.issuer_cnpj).
  const counts = await prisma.instrumentVersion.groupBy({
    by: ['issuerCnpj'],
    where: { ...asOfWhere(asOf), issuerCnpj: { in: versions.map((v) => v.issuer.cnpj) } },
    _count: { _all: true },
  });
  const countOf = new Map(counts.map((c) => [c.issuerCnpj, c._count._all]));

  return versions.map((version) => ({
    id: version.issuerId,
    cnpj: version.issuer.cnpj,
    name: version.name,
    nameSource: version.nameSource,
    houseFundId: version.houseFundId,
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
