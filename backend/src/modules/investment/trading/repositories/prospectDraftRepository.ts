import { prisma } from '@shared/database/prisma';

import type { ProspectOperationSource } from '../utils/prospectDraft';

/** Lê o ativo aprovado de Novos Ativos direto da tabela (sem importar o módulo). */
export async function prospectOperationSource(id: string): Promise<ProspectOperationSource | null> {
  const row = await prisma.assetProspect.findUnique({
    where: { id },
    select: {
      id: true,
      assetClass: true,
      stage: true,
      title: true,
      category: true,
      counterpartyName: true,
      indexer: true,
      rate: true,
      maturityDate: true,
      amount: true,
      recommendation: true,
      instrumentId: true,
      tradeOperationId: true,
    },
  });
  if (!row) return null;
  const version = row.instrumentId
    ? await prisma.instrumentVersion.findFirst({
        where: { instrumentId: row.instrumentId, knownTo: null, validTo: null },
        select: { name: true },
      })
    : null;
  const num = (v: { toString(): string } | null) => (v === null ? null : Number(v.toString()));
  return {
    ...row,
    rate: num(row.rate),
    amount: num(row.amount),
    maturityDate: row.maturityDate ? row.maturityDate.toISOString().slice(0, 10) : null,
    instrumentName: version?.name ?? null,
  };
}
