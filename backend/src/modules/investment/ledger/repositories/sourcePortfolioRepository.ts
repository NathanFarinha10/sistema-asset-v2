import { prisma } from '@shared/database/prisma';

import type { CutoffPortfolio } from '../utils/openingBalance';
import type { AdministratorPortfolio } from '../utils/reconcile';

export type SourcePortfolio = CutoffPortfolio &
  AdministratorPortfolio & {
    positionId: string;
    fundId: string | null;
    classId: string | null;
    reconstruction: boolean;
  };

/**
 * As carteiras de fonte (ABOR e reconstrução) que o livro usa, lidas das tabelas da ingestão
 * (só leitura; o livro não importa o módulo de ingestão). Vale a versão vigente da série.
 */
export async function sourcePortfolio(params: {
  fundCnpj: string;
  positionDate: string;
  source: string;
}): Promise<SourcePortfolio | null> {
  const row = await prisma.adminPosition.findFirst({
    where: {
      fundCnpj: params.fundCnpj,
      positionDate: new Date(`${params.positionDate}T00:00:00.000Z`),
      source: params.source,
      knownTo: null,
    },
    include: { lines: { orderBy: { lineOrder: 'asc' } } },
  });
  if (!row) return null;
  return {
    positionId: row.id,
    fundId: row.fundId,
    classId: row.classId,
    reconstruction: row.reconstruction,
    positionDate: params.positionDate,
    source: row.source,
    netAssets: Number(row.netAssets),
    quotaValue: Number(row.quotaValue),
    quotaCount: Number(row.quotaCount),
    receivables: row.receivables === null ? null : Number(row.receivables),
    payables: row.payables === null ? null : Number(row.payables),
    lines: row.lines.map((line) => ({
      lineOrder: line.lineOrder,
      block: line.block,
      description: line.description,
      instrumentId: line.instrumentId,
      quantity: line.quantity === null ? null : Number(line.quantity),
      marketValue: Number(line.marketValue),
      exposure: line.exposure,
    })),
  };
}
