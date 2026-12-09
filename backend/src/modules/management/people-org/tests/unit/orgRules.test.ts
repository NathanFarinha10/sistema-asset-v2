import { describe, expect, it } from 'vitest';

import { isOrgUnitKind, parentProblem, slugFrom, uniqueSlug } from '../../utils/orgRules';

describe('onde cada unidade fica (ADR 0012)', () => {
  it('o grupo fica no topo; a gestora, no grupo; a área, no grupo ou numa gestora', () => {
    expect(parentProblem('grupo', null)).toBeNull();
    expect(parentProblem('grupo', 'grupo')).toMatch(/topo/);
    expect(parentProblem('gestora', 'grupo')).toBeNull();
    expect(parentProblem('area', 'gestora')).toBeNull();
    expect(parentProblem('area', 'grupo')).toBeNull();
  });

  it('a área é a folha: nada fica dentro dela', () => {
    expect(parentProblem('area', 'area')).toMatch(/^Esta unidade fica dentro de/);
    expect(parentProblem('gestora', 'area')).toMatch(/^Esta unidade fica dentro de/);
  });

  it('toda unidade com mãe precisa dizer onde fica', () => {
    expect(parentProblem('area', null)).toBe('Escolha onde a unidade fica.');
  });
});

describe('tipos de unidade que ainda existem', () => {
  it('grupo, gestora e área; a mesa saiu do sistema e fica fora da leitura', () => {
    expect(isOrgUnitKind('grupo')).toBe(true);
    expect(isOrgUnitKind('gestora')).toBe(true);
    expect(isOrgUnitKind('area')).toBe(true);
    expect(isOrgUnitKind('mesa')).toBe(false);
  });
});

describe('identificador da unidade', () => {
  it('sem acento, minúsculo e com hífen; o repetido ganha número', () => {
    expect(slugFrom('Crédito Privado & Estruturado')).toBe('credito-privado-estruturado');
    expect(slugFrom('   ')).toBe('unidade');
    expect(uniqueSlug('credito', new Set(['credito', 'credito-2']))).toBe('credito-3');
    expect(uniqueSlug('nova-area', new Set(['credito']))).toBe('nova-area');
  });
});
