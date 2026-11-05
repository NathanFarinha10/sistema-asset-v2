import { describe, expect, it } from 'vitest';

import { canAccessSection } from '../../access';
import { canDo } from '../../capabilities';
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

describe('canDo (espelho das capacidades da API)', () => {
  it('só Backoffice e Administrador lançam, estornam e enviam arquivo', () => {
    expect(canDo('Backoffice', 'lancar_boleta')).toBe(true);
    expect(canDo('Administrador', 'estornar_lancamento')).toBe(true);
    expect(canDo('Gestão', 'lancar_boleta')).toBe(false);
    expect(canDo('Mesa', 'enviar_arquivo')).toBe(false);
  });

  it('a cota gerencial também é calculada por Gestão e Risco e compliance', () => {
    expect(canDo('Gestão', 'calcular_cota')).toBe(true);
    expect(canDo('Risco e compliance', 'calcular_cota')).toBe(true);
    expect(canDo('Mesa', 'calcular_cota')).toBe(false);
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
