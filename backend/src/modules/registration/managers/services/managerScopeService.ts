import { managerInScope, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import { currentCnpjOf, unitIdOf, type ManagerOwnedKind } from '../repositories/scopeRepository';
import { MANAGER_OUT_OF_SCOPE_MESSAGE } from '../utils/managerScope';

/**
 * O escopo por gestora no cadastro de gestoras: a pessoa só vê e edita as gestoras de que é membro
 * (quem vê todas, todas). A gestora é identificada pelo CNPJ vigente da unidade da organização;
 * unidade sem CNPJ só aparece para quem vê todas.
 */
export const managerScopeService = {
  /** Resolve a gestora dona do recurso e confere o escopo; recurso inexistente passa (a rota dá o 404). */
  async assertOwned(scope: ManagerScope, kind: ManagerOwnedKind, id: string): Promise<void> {
    if (scope.all) return;
    const unitId = await unitIdOf(kind, id);
    if (!unitId) return;
    if (!managerInScope(scope, await currentCnpjOf(unitId))) {
      throw new AppError(MANAGER_OUT_OF_SCOPE_MESSAGE, 403, { code: 'FORA_DA_GESTORA' });
    }
  },
};
