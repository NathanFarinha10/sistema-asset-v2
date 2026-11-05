import { ROLE_NAMES, type Role } from './types/auth.types';

/** O rótulo de cada papel é o próprio nome; o mapa existe para a tela não depender disso. */
export const ROLE_LABELS: Record<Role, string> = Object.fromEntries(
  ROLE_NAMES.map((name) => [name, name])
) as Record<Role, string>;

export const ROLE_ORDER: Role[] = [...ROLE_NAMES];

const VALID_ROLE_NAMES = new Set<string>(ROLE_ORDER);

// Filtra nomes de permissão desconhecidos para não quebrar a UI.
export function permissionNamesToRoles(names: readonly string[]): Role[] {
  const roles: Role[] = [];
  for (const name of names) {
    if (VALID_ROLE_NAMES.has(name)) {
      roles.push(name as Role);
    }
  }
  return roles;
}
