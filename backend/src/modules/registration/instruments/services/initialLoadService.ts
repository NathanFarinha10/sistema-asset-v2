import { randomUUID } from 'node:crypto';

import { AppError } from '@shared/errors';

import { instrumentRepository, type InitialLoadCounts } from '../repositories/instrumentRepository';
import { legacyFundsSchema, legacyInstrumentsSchema } from '../schemas/legacyExportSchemas';
import { planInitialLoad, type InitialLoadPlan, type LoadDecisions } from '../utils/initialLoad';
import { toInitialLoadRows } from '../utils/loadRows';

/**
 * Decisões do usuário de 04/11/2026 (pacote cadastro-mestre, "Decisões do usuário"). Os
 * ISINs das subclasses da casa vêm da própria exportação de fundos.
 */
export const IGNORED_SHEET_NAMES = ['CRI Teste 1'];

export interface InitialLoadReport {
  written: InitialLoadCounts;
  cashOperations: InitialLoadPlan['cashOperations'];
  sharedCodes: InitialLoadPlan['sharedCodes'];
  pendencies: InitialLoadPlan['pendencies'];
}

/** Monta o plano a partir dos arquivos crus da exportação, validados com Zod. */
export function planFromExport(rawInstruments: unknown, rawFunds: unknown): InitialLoadPlan {
  const instruments = legacyInstrumentsSchema.parse(rawInstruments);
  const funds = legacyFundsSchema.parse(rawFunds);
  const decisions: LoadDecisions = {
    ignoredSheetNames: IGNORED_SHEET_NAMES,
    houseClassIsins: funds.flatMap((fund) =>
      fund.classes.map((c) => c.isin).filter((isin): isin is string => !!isin),
    ),
  };
  return planInitialLoad(instruments, decisions);
}

/**
 * Carga inicial do cadastro de instrumentos. Roda uma vez: se já há instrumento vindo do
 * sistema anterior, recusa em vez de duplicar. Grava tudo numa transação.
 *
 * As operações de caixa, os códigos compartilhados e as pendências voltam no relatório:
 * ainda não há o livro (ADR 0003) nem a fila de pendências de dados para recebê-los.
 */
export async function runInitialLoad(
  plan: InitialLoadPlan,
  knownAt: Date,
): Promise<InitialLoadReport> {
  const alreadyLoaded = await instrumentRepository.countLegacy();
  if (alreadyLoaded > 0) {
    throw new AppError(
      `A carga inicial já foi feita: ${alreadyLoaded} instrumentos vieram do sistema anterior`,
      409,
      { code: 'INITIAL_LOAD_ALREADY_APPLIED' },
    );
  }

  const rows = toInitialLoadRows(plan, { knownAt, newId: randomUUID });
  const written = await instrumentRepository.applyInitialLoad(rows);
  return {
    written,
    cashOperations: plan.cashOperations,
    sharedCodes: plan.sharedCodes,
    pendencies: plan.pendencies,
  };
}
