import { prisma } from '@shared/database/prisma';

/**
 * De que fundo é cada recurso do cadastro de fundos (escopo por gestora). As rotas que levam o id de
 * uma subclasse, taxa, prestador, documento ou correspondência não sabem o fundo: a guarda o resolve
 * aqui e confere a gestora. Recurso que não existe devolve nulo; quem responde "não encontrado" é a
 * rota de verdade.
 */

export const FUND_OWNED_KINDS = [
  'class',
  'fundIdentifier',
  'classIdentifier',
  'fee',
  'provider',
  'document',
] as const;
export type FundOwnedKind = (typeof FUND_OWNED_KINDS)[number];

export async function fundIdOf(kind: FundOwnedKind, id: string): Promise<string | null> {
  const select = { fundId: true } as const;
  switch (kind) {
    case 'class': {
      const row = await prisma.fundClass.findUnique({ where: { id }, select });
      return row?.fundId ?? null;
    }
    case 'fundIdentifier': {
      const row = await prisma.fundIdentifier.findUnique({ where: { id }, select });
      return row?.fundId ?? null;
    }
    case 'classIdentifier': {
      const row = await prisma.fundClassIdentifier.findUnique({
        where: { id },
        select: { fundClass: { select } },
      });
      return row?.fundClass.fundId ?? null;
    }
    case 'fee': {
      const row = await prisma.fundFee.findUnique({ where: { id }, select });
      return row?.fundId ?? null;
    }
    case 'provider': {
      const row = await prisma.fundExtraProvider.findUnique({ where: { id }, select });
      return row?.fundId ?? null;
    }
    case 'document': {
      const row = await prisma.fundDocument.findUnique({ where: { id }, select });
      return row?.fundId ?? null;
    }
  }
}
