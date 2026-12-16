import { randomUUID } from 'node:crypto';

import { AppError } from '@shared/errors';

import { fundRepository, type FundLoadCounts } from '../repositories/fundRepository';
import { legacyFundsSchema } from '../schemas/legacyFundSchemas';
import {
  planFundLoad,
  type FundLoadDecisions,
  type FundLoadPlan,
  type LegacyFund,
} from '../utils/initialLoad';
import { knownNamesFromFunds, toFundLoadRows } from '../utils/loadRows';

const XEQUE_MATE = '43049803000143';

/**
 * Decisões do usuário de 04/11/2026 (pacote cadastro-mestre, "Decisões do usuário", itens 1,
 * 2 e 7): o tipo das subclasses do FII HIGH pela tabela do pacote, os campos de teste do
 * XEQUE-MATE fora e as taxas dele à espera de confirmação.
 */
export const FUND_LOAD_DECISIONS: FundLoadDecisions = {
  classOverrides: {
    BR0E33CTF000: { kind: 'senior', name: 'Senior I' },
    BR0E33CTF026: { kind: 'senior', name: 'Senior II' },
    BR0E33CTF034: { kind: 'senior', name: 'Senior III' },
    BR0E33CTF042: { kind: 'senior', name: 'Senior IV' },
    BR0E33CTF018: { kind: 'subordinada', name: 'Subordinada' },
    BR0E33CTF067: { kind: 'mezanino', name: 'Mezanino I' },
    'MEMORIA-SENIOR-V': { kind: 'senior', name: 'Senior V' },
  },
  ignoredSheetFields: { [XEQUE_MATE]: ['listed', 'ticker'] },
  feesToConfirm: [XEQUE_MATE],
};

export interface FundLoadReport {
  written: FundLoadCounts;
  pendencies: FundLoadPlan['pendencies'];
}

/** Monta o plano de fundos a partir do `fundos.json` cru, validado com Zod. */
export function planFundsFromExport(raw: unknown): { plan: FundLoadPlan; legacy: LegacyFund[] } {
  const legacy = legacyFundsSchema.parse(raw);
  return { plan: planFundLoad(legacy, FUND_LOAD_DECISIONS), legacy };
}

export { knownNamesFromFunds };

/** Carga inicial de fundos e subclasses. Roda uma vez: se já há fundo cadastrado, recusa. */
export async function runFundLoad(plan: FundLoadPlan, knownAt: Date): Promise<FundLoadReport> {
  const existing = await fundRepository.count();
  if (existing > 0) {
    throw new AppError(`A carga de fundos já foi feita: ${existing} fundos cadastrados`, 409, {
      code: 'FUND_LOAD_ALREADY_APPLIED',
    });
  }
  const written = await fundRepository.applyInitialLoad(
    toFundLoadRows(plan, { knownAt, newId: randomUUID }),
  );
  return { written, pendencies: plan.pendencies };
}

/** O id de cada fundo pelo CNPJ, para quem precisa ligar algo ao fundo. */
export const fundIdsByCnpj = (): Promise<Map<string, string>> => fundRepository.idsByCnpj();
