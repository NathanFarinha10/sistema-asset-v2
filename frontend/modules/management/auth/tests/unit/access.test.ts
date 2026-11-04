import { describe, expect, it } from 'vitest';

import { canAccessSection } from '../../access';
import { permissionNamesToRoles, ROLE_ORDER } from '../../roles';

describe('canAccessSection', () => {
  it('libera as seções de todos para qualquer papel', () => {
    for (const role of ROLE_ORDER) {
      expect(canAccessSection(role, 'dashboard')).toBe(true);
      expect(canAccessSection(role, 'operacao')).toBe(true);
    }
  });

  it('restringe Gestão a administradores e gestão', () => {
    expect(canAccessSection('Administrador', 'gestao')).toBe(true);
    expect(canAccessSection('Gestão', 'gestao')).toBe(true);
    expect(canAccessSection('Mesa', 'gestao')).toBe(false);
    expect(canAccessSection('Backoffice', 'gestao')).toBe(false);
  });

  it('esconde Oportunidades do backoffice', () => {
    expect(canAccessSection('Backoffice', 'oportunidades')).toBe(false);
    expect(canAccessSection('Mesa', 'oportunidades')).toBe(true);
  });
});

describe('permissionNamesToRoles', () => {
  it('descarta nomes de permissão desconhecidos', () => {
    expect(permissionNamesToRoles(['Mesa', 'Advisor', 'Backoffice'])).toEqual([
      'Mesa',
      'Backoffice',
    ]);
  });
});
