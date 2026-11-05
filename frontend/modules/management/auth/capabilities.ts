import type { Role } from './types/auth.types';

/**
 * O que cada papel pode fazer: espelho de `backend/src/shared/domain/capabilities.ts`, só para
 * esconder o botão de quem não pode. A autoridade é a API, que recusa com 403
 * (`SEM_PERMISSAO`). Na tela vale o papel ativo.
 */
export const CAPABILITIES = {
  lancar_boleta: ['Administrador', 'Backoffice'],
  estornar_lancamento: ['Administrador', 'Backoffice'],
  calcular_cota: ['Administrador', 'Backoffice', 'Gestão', 'Risco e compliance'],
  enviar_arquivo: ['Administrador', 'Backoffice'],
  sincronizar_pendencias: ['Administrador', 'Backoffice'],
} as const satisfies Record<string, readonly Role[]>;

export type Capability = keyof typeof CAPABILITIES;

export function canDo(role: Role, capability: Capability): boolean {
  const allowed: readonly Role[] = CAPABILITIES[capability];
  return allowed.includes(role);
}
