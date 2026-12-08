import { prisma } from '@shared/database/prisma';

import type { ProspectDraftSource } from '../utils/prospectDraft';

/** Lê o ativo em análise de Novos Ativos direto da tabela (sem importar o módulo). */
export async function prospectDraftSource(id: string): Promise<ProspectDraftSource | null> {
  return prisma.assetProspect.findUnique({
    where: { id },
    select: {
      id: true,
      assetClass: true,
      title: true,
      category: true,
      desk: true,
      counterpartyCnpj: true,
      code: true,
      instrumentId: true,
    },
  });
}
