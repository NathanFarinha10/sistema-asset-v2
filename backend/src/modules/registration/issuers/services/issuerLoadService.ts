import { randomUUID } from 'node:crypto';

import { AppError } from '@shared/errors';

import { issuerRepository } from '../repositories/issuerRepository';
import { legacyIssuersSchema } from '../schemas/legacyIssuerSchemas';
import { planIssuerLoad, type IssuerLoadPlan, type KnownNames } from '../utils/initialLoad';
import { toIssuerLoadRows } from '../utils/loadRows';

/** Monta o plano de emissores a partir do `emissores.json` cru, validado com Zod. */
export function planIssuersFromExport(raw: unknown, knownNames: KnownNames): IssuerLoadPlan {
  return planIssuerLoad(legacyIssuersSchema.parse(raw), knownNames);
}

/**
 * Carga inicial de emissores. Roda uma vez: se já há emissor cadastrado, recusa. Precisa dos
 * fundos já cadastrados, para ligar o emissor que é fundo da casa.
 */
export async function runIssuerLoad(
  plan: IssuerLoadPlan,
  fundIdByCnpj: ReadonlyMap<string, string>,
  knownAt: Date,
): Promise<{
  written: { issuers: number; issuerVersions: number };
  pendencies: IssuerLoadPlan['pendencies'];
}> {
  const existing = await issuerRepository.count();
  if (existing > 0) {
    throw new AppError(
      `A carga de emissores já foi feita: ${existing} emissores cadastrados`,
      409,
      {
        code: 'ISSUER_LOAD_ALREADY_APPLIED',
      },
    );
  }
  const missingFund = plan.issuers.find(
    (i) => i.houseFundCnpj && !fundIdByCnpj.has(i.houseFundCnpj),
  );
  if (missingFund) {
    throw new AppError(
      `O fundo da casa ${missingFund.houseFundCnpj} ainda não está cadastrado; carregue os fundos antes`,
      409,
      { code: 'HOUSE_FUND_NOT_LOADED' },
    );
  }
  const written = await issuerRepository.applyInitialLoad(
    toIssuerLoadRows(plan, fundIdByCnpj, { knownAt, newId: randomUUID }),
  );
  return { written, pendencies: plan.pendencies };
}
