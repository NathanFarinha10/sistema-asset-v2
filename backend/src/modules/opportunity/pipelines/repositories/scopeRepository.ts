import type { Prisma } from '@prisma/client';

import { fundScopeWhere } from '@shared/database/managerScope';
import { prisma } from '@shared/database/prisma';
import type { ManagerScope } from '@shared/domain/managerScope';

/**
 * O escopo por gestora nos funis de Oportunidades. A regra segue a relação com o fundo (decisão da
 * fase 2): a oportunidade, o fundo em estruturação, o fundo operacionalizado e a meta de captação
 * que apontam para um fundo seguem a gestora dele; o que ainda não tem fundo é pré-fundo ("o que
 * ainda não é carteira") e fica visível a todos os autenticados. O ativo em análise (Novos Ativos)
 * não tem fundo e fica aberto.
 */

/** A oportunidade sem fundo é de todos; com fundo, só das gestoras da pessoa. Vazio = todas. */
export function opportunityScopeWhere(scope: ManagerScope): Prisma.OpportunityWhereInput {
  const fund = fundScopeWhere(scope);
  return fund ? { OR: [{ fundId: null }, { fund }] } : {};
}

/**
 * O fundo em estruturação segue o fundo do Cadastro que ele já ganhou e o fundo da oportunidade de
 * onde veio: nenhum dos dois pode estar fora do escopo. Sem fundo em nenhum, é de todos.
 */
export function structuringScopeWhere(scope: ManagerScope): Prisma.StructuringFundWhereInput {
  const fund = fundScopeWhere(scope);
  if (!fund) return {};
  return {
    AND: [
      { OR: [{ fundId: null }, { fund }] },
      {
        OR: [
          { opportunityId: null },
          { opportunity: { is: { OR: [{ fundId: null }, { fund }] } } },
        ],
      },
    ],
  };
}

/** O fundo operacionalizado é sempre de um fundo: só os das gestoras da pessoa. */
export function operationalScopeWhere(scope: ManagerScope): Prisma.OperationalFundWhereInput {
  const fund = fundScopeWhere(scope);
  return fund ? { fund } : {};
}

/** A meta de captação é sempre de um fundo: só as dos fundos das gestoras da pessoa. */
export function targetScopeWhere(scope: ManagerScope): Prisma.CaptureTargetWhereInput {
  const fund = fundScopeWhere(scope);
  return fund ? { fund } : {};
}

/* ------------------------- de que fundo é cada recurso (para a guarda) ------------------------- */

export const PIPELINE_OWNED_KINDS = [
  'opportunity',
  'structuring',
  'activity',
  'document',
  'participant',
  'approval',
  'operational',
  'target',
] as const;
export type PipelineOwnedKind = (typeof PIPELINE_OWNED_KINDS)[number];

const present = (ids: readonly (string | null | undefined)[]): string[] =>
  ids.filter((id): id is string => Boolean(id));

const fundOnly = { fundId: true } as const;
const structuringFunds = { fundId: true, opportunity: { select: fundOnly } } as const;
const ownerFunds = {
  opportunity: { select: fundOnly },
  structuringFund: { select: structuringFunds },
} as const;

/**
 * Os fundos a que o recurso aponta (o do próprio e o da oportunidade dona). Vazio quando o recurso
 * não tem fundo (pré-fundo, de todos) ou não existe (a rota dá o 404).
 */
export async function fundIdsOf(kind: PipelineOwnedKind, id: string): Promise<string[]> {
  switch (kind) {
    case 'opportunity': {
      const row = await prisma.opportunity.findUnique({ where: { id }, select: fundOnly });
      return present([row?.fundId]);
    }
    case 'structuring': {
      const row = await prisma.structuringFund.findUnique({
        where: { id },
        select: structuringFunds,
      });
      return present([row?.fundId, row?.opportunity?.fundId]);
    }
    case 'activity': {
      const row = await prisma.structuringActivity.findUnique({
        where: { id },
        select: { structuringFund: { select: structuringFunds } },
      });
      const structuring = row?.structuringFund;
      return present([structuring?.fundId, structuring?.opportunity?.fundId]);
    }
    case 'document': {
      const row = await prisma.pipelineDocument.findUnique({
        where: { id },
        select: ownerFunds,
      });
      return present([
        row?.opportunity?.fundId,
        row?.structuringFund?.fundId,
        row?.structuringFund?.opportunity?.fundId,
      ]);
    }
    case 'participant': {
      const row = await prisma.pipelineParticipant.findUnique({
        where: { id },
        select: ownerFunds,
      });
      return present([
        row?.opportunity?.fundId,
        row?.structuringFund?.fundId,
        row?.structuringFund?.opportunity?.fundId,
      ]);
    }
    case 'approval': {
      const row = await prisma.opportunityApproval.findUnique({
        where: { id },
        select: { opportunity: { select: fundOnly } },
      });
      return present([row?.opportunity.fundId]);
    }
    case 'operational': {
      const row = await prisma.operationalFund.findUnique({ where: { id }, select: fundOnly });
      return present([row?.fundId]);
    }
    case 'target': {
      const row = await prisma.captureTarget.findUnique({ where: { id }, select: fundOnly });
      return present([row?.fundId]);
    }
  }
}
