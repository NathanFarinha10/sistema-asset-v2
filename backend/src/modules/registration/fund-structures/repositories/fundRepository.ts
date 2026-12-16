import { prisma } from '@shared/database/prisma';

import type { FundLoadRows } from '../utils/loadRows';

export interface FundLoadCounts {
  funds: number;
  fundVersions: number;
  fundIdentifiers: number;
  classes: number;
  classVersions: number;
  classIdentifiers: number;
}

export const fundRepository = {
  count: (): Promise<number> => prisma.fund.count(),

  /** O id de cada fundo pelo CNPJ (para ligar o emissor ao fundo da casa). */
  idsByCnpj: async (): Promise<Map<string, string>> => {
    const funds = await prisma.fund.findMany({ select: { id: true, cnpj: true } });
    return new Map(funds.map((fund) => [fund.cnpj, fund.id]));
  },

  /** Grava fundos, versões, nomes, subclasses e identificadores numa transação. */
  applyInitialLoad: (rows: FundLoadRows): Promise<FundLoadCounts> =>
    prisma.$transaction(
      async (tx) => ({
        funds: (await tx.fund.createMany({ data: rows.funds })).count,
        fundVersions: (await tx.fundVersion.createMany({ data: rows.fundVersions })).count,
        fundIdentifiers: (await tx.fundIdentifier.createMany({ data: rows.fundIdentifiers })).count,
        classes: (await tx.fundClass.createMany({ data: rows.classes })).count,
        classVersions: (await tx.fundClassVersion.createMany({ data: rows.classVersions })).count,
        classIdentifiers: (await tx.fundClassIdentifier.createMany({ data: rows.classIdentifiers }))
          .count,
      }),
      { timeout: 60_000 },
    ),
};
