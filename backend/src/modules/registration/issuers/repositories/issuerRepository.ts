import { prisma } from '@shared/database/prisma';

import type { IssuerLoadRows } from '../utils/loadRows';

export const issuerRepository = {
  count: (): Promise<number> => prisma.issuer.count(),

  /** Grava emissores e versões numa transação. */
  applyInitialLoad: (rows: IssuerLoadRows): Promise<{ issuers: number; issuerVersions: number }> =>
    prisma.$transaction(async (tx) => ({
      issuers: (await tx.issuer.createMany({ data: rows.issuers })).count,
      issuerVersions: (await tx.issuerVersion.createMany({ data: rows.issuerVersions })).count,
    })),
};
