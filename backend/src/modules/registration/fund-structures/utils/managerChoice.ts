import { managerInScope, type ManagerScope } from '@shared/domain/managerScope';

export const MANAGER_REQUIRED_MESSAGE =
  'Informe a gestora do fundo: o fundo sem gestora só é visto por quem acessa todas as gestoras.';
export const MANAGER_NOT_YOURS_MESSAGE =
  'Você só pode pôr o fundo numa gestora de que faz parte. Peça à Gestão para incluí-lo na gestora.';

/**
 * A gestora que se escolhe na ficha do fundo (escopo por gestora). Quem não vê todas só põe o fundo
 * numa gestora de que faz parte: criar ou trocar para outra deixaria o fundo fora do alcance da
 * própria pessoa, e limpar a gestora faria o fundo sumir (fundo sem gestora só aparece para quem vê
 * todas). Devolve a mensagem da recusa, ou nulo quando a escolha vale. Função pura.
 */
export function managerChoiceProblem(
  scope: ManagerScope,
  managerCnpj: string | null,
): string | null {
  if (managerInScope(scope, managerCnpj)) return null;
  return managerCnpj === null ? MANAGER_REQUIRED_MESSAGE : MANAGER_NOT_YOURS_MESSAGE;
}
