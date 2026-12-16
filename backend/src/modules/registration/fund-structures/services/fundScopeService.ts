import { assertFundsInScope } from '@shared/database/managerScope';
import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import { fundIdOf, type FundOwnedKind } from '../repositories/scopeRepository';
import { managerChoiceProblem } from '../utils/managerChoice';

/**
 * O escopo por gestora no cadastro de fundos: o recurso de um fundo (subclasse, taxa, prestador,
 * documento, correspondência) só se lê ou escreve se o fundo dono é de uma gestora da pessoa.
 */
export const fundScopeService = {
  /** Resolve o fundo dono do recurso e confere a gestora; recurso inexistente passa (a rota dá o 404). */
  async assertOwned(scope: ManagerScope, kind: FundOwnedKind, id: string): Promise<void> {
    if (scope.all) return;
    const fundId = await fundIdOf(kind, id);
    if (fundId) await assertFundsInScope(scope, [fundId]);
  },

  /** A gestora escolhida na criação ou na troca da ficha do fundo (`undefined` = não mexe). */
  assertManagerChoice(scope: ManagerScope, managerCnpj: string | null | undefined): void {
    if (managerCnpj === undefined) return;
    const problem = managerChoiceProblem(scope, managerCnpj);
    if (problem) throw new AppError(problem, 403, { code: 'FORA_DA_GESTORA' });
  },
};
