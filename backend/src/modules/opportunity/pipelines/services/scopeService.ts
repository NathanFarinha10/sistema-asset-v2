import { assertFundsInScope } from '@shared/database/managerScope';
import type { ManagerScope } from '@shared/domain/managerScope';

import { fundIdsOf, type PipelineOwnedKind } from '../repositories/scopeRepository';

/**
 * Confere o escopo por gestora de um recurso dos funis: resolve os fundos a que ele aponta e exige
 * que cada um seja de uma gestora da pessoa. Recurso sem fundo (pré-fundo) ou inexistente passa:
 * o primeiro é de todos, e o segundo recebe o 404 da rota. Fora do escopo, 403 `FORA_DA_GESTORA`.
 */
export const pipelineScopeService = {
  async assertOwned(scope: ManagerScope, kind: PipelineOwnedKind, id: string): Promise<void> {
    if (scope.all) return;
    await assertFundsInScope(scope, await fundIdsOf(kind, id));
  },
};
