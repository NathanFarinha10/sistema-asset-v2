import {
  CAPABILITIES,
  CAPABILITY_LABELS,
  defaultRoleHas,
  hasCapability,
  LOCKED_ROLES,
  policyKey,
  roleHasCapability,
  rolesWithCapability,
  type Capability,
  type CapabilityPolicy,
} from '@shared/domain/capabilities';
import { ROLES } from '@shared/domain/roles';

/**
 * Regras de acesso (Gestão › Usuários e Acessos): funções puras, sem banco nem `req/res`.
 *
 * O padrão mora no código (`capabilities.ts`); o Administrador só guarda o que muda: o papel que
 * passa a ter ou deixa de ter uma capacidade, a página que um papel passa a ver ou deixa de ver
 * e a exceção por pessoa. Administrador e Desenvolvimento não se editam: sempre têm tudo.
 */

export const ROLE_NAMES = ROLES.map((role) => role.name as string);
export const CAPABILITY_IDS = Object.keys(CAPABILITIES) as [Capability, ...Capability[]];

/** O id de página do `navegacao.json` (`usuarios`, `pessoas-org`…). */
export const PAGE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}$/;

export const isCapability = (value: string): value is Capability =>
  (CAPABILITY_IDS as string[]).includes(value);

export const isRole = (value: string) => ROLE_NAMES.includes(value);

export const isLockedRole = (role: string) => (LOCKED_ROLES as readonly string[]).includes(role);

/** A linha de ajuste de papel, como vem do banco. */
export interface RoleCapabilityRow {
  role: string;
  capability: string;
  granted: boolean;
}

/** A linha de exceção por pessoa, como vem do banco. */
export interface UserCapabilityRow {
  userId: string;
  capability: string;
  granted: boolean;
}

/** Monta a política que o `capabilities.ts` consulta. */
export function buildPolicy(
  roleRows: readonly RoleCapabilityRow[],
  userRows: readonly UserCapabilityRow[],
): CapabilityPolicy {
  return {
    roles: new Map(roleRows.map((row) => [policyKey(row.role, row.capability), row.granted])),
    users: new Map(userRows.map((row) => [policyKey(row.userId, row.capability), row.granted])),
  };
}

/** Cada capacidade com o nome, o que o código dá (`padrao`) e o que vale hoje (`atual`). */
export function capabilityCatalog() {
  return CAPABILITY_IDS.map((id) => ({
    id,
    nome: CAPABILITY_LABELS[id],
    padrao: ROLE_NAMES.filter((role) => defaultRoleHas(role, id)),
    atual: rolesWithCapability(id),
  }));
}

/**
 * Ajuste igual ao padrão não precisa ser guardado: a linha some e o papel volta a seguir o
 * código. Devolve o que gravar: `null` apaga o ajuste.
 */
export function roleAdjustment(
  role: string,
  capability: Capability,
  granted: boolean | null,
): boolean | null {
  if (granted === null) return null;
  return defaultRoleHas(role, capability) === granted ? null : granted;
}

/** As capacidades que a pessoa tem agora, com o papel ativo e as exceções dela. */
export function effectiveCapabilities(
  roles: readonly string[],
  userId: string | null,
): Capability[] {
  return CAPABILITY_IDS.filter((id) => hasCapability(roles, id, userId));
}

/** A capacidade pelos papéis da pessoa, sem a exceção (para mostrar o que a exceção muda). */
export const byRoles = (roles: readonly string[], capability: Capability) =>
  roles.some((role) => roleHasCapability(role, capability));
