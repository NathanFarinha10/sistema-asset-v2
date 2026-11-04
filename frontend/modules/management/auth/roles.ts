import type { Role } from './types/auth.types';

export const ROLE_LABELS: Record<Role, string> = {
  Administrador: 'Administrador',
  Gestão: 'Gestão',
  Mesa: 'Mesa',
  'Risco e compliance': 'Risco e compliance',
  Backoffice: 'Backoffice',
};

export const ROLE_ORDER: Role[] = [
  'Administrador',
  'Gestão',
  'Mesa',
  'Risco e compliance',
  'Backoffice',
];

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
