import { describe, expect, it } from 'vitest';

import { buildManagerScope, itemInScope, managerInScope } from './managerScope';

const GESTORA_A = '11111111000111';
const GESTORA_B = '22222222000122';

const member = (managerCnpjs: string[], scopeAll = false, permissions: string[] = []) =>
  buildManagerScope({ userId: 'u1', permissions, scopeAll, managerCnpjs });

describe('escopo por gestora', () => {
  it('quem não tem vínculo nem "todas" não enxerga nenhuma gestora', () => {
    const scope = member([]);
    expect(scope.all).toBe(false);
    expect(managerInScope(scope, GESTORA_A)).toBe(false);
  });

  it('o membro enxerga só as gestoras de que faz parte', () => {
    const scope = member([GESTORA_A]);
    expect(managerInScope(scope, GESTORA_A)).toBe(true);
    expect(managerInScope(scope, GESTORA_B)).toBe(false);
  });

  it('o acesso explícito a todas e os papéis de administração enxergam tudo', () => {
    expect(member([], true).all).toBe(true);
    expect(member([], false, ['Administrador']).all).toBe(true);
    expect(member([], false, ['Desenvolvimento']).all).toBe(true);
    expect(member([], false, ['Operações']).all).toBe(false);
  });

  it('fundo sem gestora conhecida só aparece para quem vê todas', () => {
    expect(managerInScope(member([GESTORA_A]), null)).toBe(false);
    expect(managerInScope(member([], true), null)).toBe(true);
  });

  it('o CNPJ repetido não duplica o escopo', () => {
    expect(member([GESTORA_B, GESTORA_A, GESTORA_A]).managerCnpjs).toEqual([GESTORA_A, GESTORA_B]);
  });

  describe('tarefa', () => {
    const task = {
      fundId: 'f1',
      managerCnpj: GESTORA_A,
      createdBy: 'outra',
      assigneeId: null,
    };

    it('a tarefa de um fundo segue a gestora do fundo', () => {
      expect(itemInScope(member([GESTORA_A]), task)).toBe(true);
      expect(itemInScope(member([GESTORA_B]), task)).toBe(false);
      expect(itemInScope(member([]), task)).toBe(false);
      expect(itemInScope(member([], true), task)).toBe(true);
    });

    it('a tarefa sem fundo é de quem a criou ou está com ela, e de quem vê todas', () => {
      const loose = { fundId: null, managerCnpj: null, createdBy: 'outra', assigneeId: null };
      expect(itemInScope(member([GESTORA_A]), loose)).toBe(false);
      expect(itemInScope(member([]), { ...loose, createdBy: 'u1' })).toBe(true);
      expect(itemInScope(member([]), { ...loose, assigneeId: 'u1' })).toBe(true);
      expect(itemInScope(member([], true), loose)).toBe(true);
    });
  });
});
