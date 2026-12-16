import { managerInScope, type ManagerScope } from '@shared/domain/managerScope';

/** O que a pessoa lê quando abre ou edita uma gestora de que não faz parte. */
export const MANAGER_OUT_OF_SCOPE_MESSAGE =
  'Você não faz parte desta gestora. Peça à Gestão para incluí-lo nela.';

/**
 * Das gestoras da organização, as que o escopo alcança (pelo CNPJ vigente da unidade): as de que a
 * pessoa é membro; todas, para quem vê todas. Unidade sem CNPJ só aparece para quem vê todas.
 */
export function managersInScope<T extends { cnpj: string | null }>(
  units: readonly T[],
  scope: ManagerScope,
): T[] {
  return units.filter((unit) => managerInScope(scope, unit.cnpj));
}
