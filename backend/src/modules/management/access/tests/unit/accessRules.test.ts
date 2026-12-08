import { afterEach, describe, expect, it } from 'vitest';

import {
  hasCapability,
  roleHasCapability,
  rolesWithCapability,
  setCapabilityPolicy,
} from '@shared/domain/capabilities';

import {
  buildPolicy,
  capabilityCatalog,
  effectiveCapabilities,
  isLockedRole,
  roleAdjustment,
} from '../../utils/accessRules';

afterEach(() => setCapabilityPolicy(null));

describe('padrão do código', () => {
  it('sem política, vale o que o código dá', () => {
    expect(hasCapability(['Operações'], 'lancar_boleta')).toBe(true);
    expect(hasCapability(['Trader'], 'lancar_boleta')).toBe(false);
    expect(rolesWithCapability('lancar_boleta')).toEqual(['Administrador', 'Operações']);
  });

  it('o catálogo traz o nome de toda capacidade, o padrão e o que vale hoje', () => {
    const catalog = capabilityCatalog();
    expect(catalog.length).toBeGreaterThan(30);
    expect(catalog.every((item) => item.nome.length > 0)).toBe(true);
    const boleta = catalog.find((item) => item.id === 'lancar_boleta');
    expect(boleta?.padrao).toEqual(['Administrador', 'Operações']);
    expect(boleta?.atual).toEqual(boleta?.padrao);
  });
});

describe('ajuste por papel', () => {
  it('o papel passa a ter a capacidade', () => {
    setCapabilityPolicy(
      buildPolicy([{ role: 'Trader', capability: 'lancar_boleta', granted: true }], []),
    );
    expect(hasCapability(['Trader'], 'lancar_boleta')).toBe(true);
    expect(rolesWithCapability('lancar_boleta')).toContain('Trader');
  });

  it('o papel deixa de ter a capacidade', () => {
    setCapabilityPolicy(
      buildPolicy([{ role: 'Operações', capability: 'lancar_boleta', granted: false }], []),
    );
    expect(hasCapability(['Operações'], 'lancar_boleta')).toBe(false);
    expect(roleHasCapability('Administrador', 'lancar_boleta')).toBe(true);
  });

  it('Administrador e Desenvolvimento não perdem nada, mesmo com linha no banco', () => {
    setCapabilityPolicy(
      buildPolicy([{ role: 'Administrador', capability: 'lancar_boleta', granted: false }], []),
    );
    expect(hasCapability(['Administrador'], 'lancar_boleta')).toBe(true);
    expect(isLockedRole('Administrador')).toBe(true);
    expect(isLockedRole('Desenvolvimento')).toBe(true);
    expect(isLockedRole('Trader')).toBe(false);
  });

  it('com dois papéis, basta um ter', () => {
    setCapabilityPolicy(
      buildPolicy([{ role: 'Operações', capability: 'lancar_boleta', granted: false }], []),
    );
    expect(hasCapability(['Operações', 'Administrador'], 'lancar_boleta')).toBe(true);
  });
});

describe('exceção por pessoa', () => {
  it('concede o que o papel não dá', () => {
    setCapabilityPolicy(
      buildPolicy([], [{ userId: 'u1', capability: 'lancar_boleta', granted: true }]),
    );
    expect(hasCapability(['Trader'], 'lancar_boleta', 'u1')).toBe(true);
    expect(hasCapability(['Trader'], 'lancar_boleta', 'u2')).toBe(false);
    expect(hasCapability(['Trader'], 'lancar_boleta')).toBe(false);
  });

  it('retira o que o papel dá, e vale por cima dos papéis', () => {
    setCapabilityPolicy(
      buildPolicy([], [{ userId: 'u1', capability: 'lancar_boleta', granted: false }]),
    );
    expect(hasCapability(['Operações', 'Administrador'], 'lancar_boleta', 'u1')).toBe(false);
    expect(hasCapability(['Operações'], 'lancar_boleta', 'u2')).toBe(true);
  });

  it('o acesso efetivo lista o que a pessoa tem no papel e na exceção', () => {
    setCapabilityPolicy(
      buildPolicy(
        [],
        [
          { userId: 'u1', capability: 'lancar_boleta', granted: false },
          { userId: 'u1', capability: 'esteira_ordem', granted: true },
        ],
      ),
    );
    const own = effectiveCapabilities(['Operações'], 'u1');
    expect(own).not.toContain('lancar_boleta');
    expect(own).toContain('esteira_ordem');
    expect(own).toContain('enviar_arquivo');
  });
});

describe('roleAdjustment', () => {
  it('ajuste igual ao padrão não se guarda', () => {
    expect(roleAdjustment('Operações', 'lancar_boleta', true)).toBeNull();
    expect(roleAdjustment('Trader', 'lancar_boleta', false)).toBeNull();
  });

  it('ajuste diferente do padrão se guarda', () => {
    expect(roleAdjustment('Trader', 'lancar_boleta', true)).toBe(true);
    expect(roleAdjustment('Operações', 'lancar_boleta', false)).toBe(false);
  });

  it('nulo restaura o padrão', () => {
    expect(roleAdjustment('Trader', 'lancar_boleta', null)).toBeNull();
  });
});
