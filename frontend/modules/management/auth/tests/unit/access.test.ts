import { describe, expect, it } from 'vitest';

import { canAccessDevPanel, canAccessSection } from '../../access';
import { canDo } from '../../capabilities';
import { permissionNamesToRoles, ROLE_ORDER } from '../../roles';

describe('canAccessSection', () => {
  it('libera as seções de todos para qualquer papel', () => {
    expect(ROLE_ORDER).toHaveLength(11);
    for (const role of ROLE_ORDER) {
      expect(canAccessSection(role, 'dashboard')).toBe(true);
      expect(canAccessSection(role, 'operacao')).toBe(true);
    }
  });

  it('Gestão é de quem governa: Administrador, Diretor de gestão e Diretor de risco', () => {
    expect(canAccessSection('Administrador', 'gestao')).toBe(true);
    expect(canAccessSection('Diretor de gestão', 'gestao')).toBe(true);
    expect(canAccessSection('Diretor de risco e compliance', 'gestao')).toBe(true);
    expect(canAccessSection('Gestor de portfólio', 'gestao')).toBe(false);
    expect(canAccessSection('Operações', 'gestao')).toBe(false);
  });

  it('Oportunidades é de quem origina e capta, não de operações', () => {
    expect(canAccessSection('Operações', 'oportunidades')).toBe(false);
    expect(canAccessSection('Analista de investimentos', 'oportunidades')).toBe(true);
    expect(canAccessSection('Comercial e RI', 'oportunidades')).toBe(true);
  });
});

describe('canAccessDevPanel', () => {
  it('só entra quem tem o papel Desenvolvimento entre os seus, seja qual for o ativo', () => {
    expect(canAccessDevPanel(['Administrador', 'Desenvolvimento'])).toBe(true);
    expect(canAccessDevPanel(['Desenvolvimento'])).toBe(true);
    expect(canAccessDevPanel(['Administrador'])).toBe(false);
    expect(canAccessDevPanel([])).toBe(false);
  });
});

describe('canDo (espelho das capacidades da API)', () => {
  it('só Operações e Administrador lançam, estornam e enviam arquivo', () => {
    expect(canDo('Operações', 'lancar_boleta')).toBe(true);
    expect(canDo('Administrador', 'estornar_lancamento')).toBe(true);
    expect(canDo('Diretor de gestão', 'lancar_boleta')).toBe(false);
    expect(canDo('Trader', 'enviar_arquivo')).toBe(false);
  });

  it('a cota gerencial também é calculada por gestão, risco e controller', () => {
    expect(canDo('Diretor de gestão', 'calcular_cota')).toBe(true);
    expect(canDo('Analista de risco e compliance', 'calcular_cota')).toBe(true);
    expect(canDo('Controller', 'calcular_cota')).toBe(true);
    expect(canDo('Analista de investimentos', 'calcular_cota')).toBe(false);
  });

  it('a organização é editada pelo Administrador e pelo Diretor de gestão', () => {
    expect(canDo('Diretor de gestão', 'editar_organizacao')).toBe(true);
    expect(canDo('Gestor de portfólio', 'editar_organizacao')).toBe(false);
  });
});

describe('permissionNamesToRoles', () => {
  it('descarta nomes de permissão desconhecidos, inclusive os de antes do ADR 0012', () => {
    expect(permissionNamesToRoles(['Trader', 'Mesa', 'Operações', 'Backoffice'])).toEqual([
      'Trader',
      'Operações',
    ]);
  });
});
