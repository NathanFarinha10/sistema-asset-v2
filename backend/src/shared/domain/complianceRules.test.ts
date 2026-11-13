import { describe, expect, it } from 'vitest';

import {
  effectiveRules,
  evaluateRules,
  isTemplate,
  ruleActual,
  ruleExposures,
  ruleTemplates,
  type ComplianceRule,
  type RulePosition,
} from './complianceRules';

const position = (over: Partial<RulePosition>): RulePosition => ({
  segment: 'credito_privado',
  description: 'Papel',
  issuer: null,
  indexer: null,
  marketValue: 0,
  ...over,
});

const rule = (over: Partial<ComplianceRule>): ComplianceRule => ({
  id: 'r1',
  name: 'Regra',
  kind: 'issuer_max',
  target: null,
  limitPct: 20,
  direction: 'max',
  severity: 'alerta',
  source: 'regulamento',
  active: true,
  ...over,
});

describe('regras-modelo', () => {
  it('todo perfil tem emissor e ativo a 20%, como alerta', () => {
    const rules = ruleTemplates('FII');
    expect(rules.map((r) => [r.kind, r.limitPct, r.severity])).toEqual([
      ['issuer_max', 20, 'alerta'],
      ['asset_max', 20, 'alerta'],
    ]);
    expect(rules.every(isTemplate)).toBe(true);
  });

  it('o FIDC ganha o mínimo de 50% em crédito, bloqueante', () => {
    const [first] = ruleTemplates('FIDC');
    expect(first).toMatchObject({
      kind: 'segment_min',
      target: 'credito_privado',
      limitPct: 50,
      direction: 'min',
      severity: 'bloqueante',
    });
  });

  it('a regra cadastrada do mesmo tipo e alvo substitui o modelo', () => {
    const registered = rule({ id: 'uuid', kind: 'issuer_max', limitPct: 10 });
    const rules = effectiveRules(ruleTemplates('FII'), [registered]);
    expect(rules.map((r) => r.id)).toEqual(['tpl:asset_max:all', 'uuid']);
  });

  it('a regra cadastrada com outro alvo convive com o modelo', () => {
    const registered = rule({ id: 'uuid', kind: 'issuer_max', target: '11111111000111' });
    expect(effectiveRules(ruleTemplates('FII'), [registered])).toHaveLength(3);
  });
});

describe('o número da regra', () => {
  it('emissor: soma os papéis do mesmo emissor e pega o maior', () => {
    const positions = [
      position({ issuer: 'A', marketValue: 30 }),
      position({ issuer: 'A', marketValue: 10 }),
      position({ issuer: 'B', marketValue: 25 }),
      position({ issuer: null, marketValue: 500 }),
    ];
    expect(ruleActual(rule({}), positions, 100)).toBe(40);
  });

  it('concentração mede tamanho: o vendido é compensado no emissor e tomado em módulo (regra 6)', () => {
    const positions = [
      position({ issuer: 'A', marketValue: 10 }),
      position({ issuer: 'B', marketValue: -30 }),
      position({ issuer: 'B', marketValue: 5 }),
    ];
    expect(ruleActual(rule({}), positions, 100)).toBe(25);
  });

  it('emissor com alvo mede só aquele emissor', () => {
    const positions = [
      position({ issuer: 'A', marketValue: 30 }),
      position({ issuer: 'B', marketValue: 45 }),
    ];
    expect(ruleActual(rule({ target: 'A' }), positions, 100)).toBe(30);
  });

  it('ativo: os lotes do mesmo instrumento somam (CRI 22G0893940 do HGI ATIV, em dois lotes)', () => {
    const positions = [
      position({ assetKey: 'cri-22G', marketValue: 12 }),
      position({ assetKey: 'cri-22G', marketValue: 11 }),
      position({ assetKey: 'outro', marketValue: 15 }),
    ];
    expect(ruleActual(rule({ kind: 'asset_max' }), positions, 100)).toBe(23);
  });

  it('ativo sem chave de instrumento: cada linha é um ativo, como no pré-trade', () => {
    const positions = [position({ marketValue: 12 }), position({ marketValue: 11 })];
    expect(ruleActual(rule({ kind: 'asset_max' }), positions, 100)).toBe(12);
  });

  it('ativo: o caixa não é um ativo concentrado', () => {
    const positions = [
      position({ segment: 'caixa', marketValue: 90 }),
      position({ marketValue: 10 }),
    ];
    expect(ruleActual(rule({ kind: 'asset_max' }), positions, 100)).toBe(10);
  });

  it('segmento: soma com o sinal', () => {
    const positions = [
      position({ segment: 'credito_privado', marketValue: 60 }),
      position({ segment: 'credito_privado', marketValue: -10 }),
      position({ segment: 'fundos', marketValue: 40 }),
    ];
    const r = rule({ kind: 'segment_min', target: 'credito_privado', direction: 'min' });
    expect(ruleActual(r, positions, 100)).toBe(50);
  });

  it('maiores emissores: soma os N maiores (padrão 5)', () => {
    const positions = ['A', 'B', 'C', 'D', 'E', 'F'].map((issuer, i) =>
      position({ issuer, marketValue: 10 + i }),
    );
    expect(ruleActual(rule({ kind: 'top_issuers_max' }), positions, 100)).toBeCloseTo(65, 9);
    expect(ruleActual(rule({ kind: 'top_issuers_max', target: '2' }), positions, 100)).toBeCloseTo(
      29,
      9,
    );
  });

  it('PL zero dá zero no motor; quem decide que a regra não se aplica é a avaliação', () => {
    expect(ruleActual(rule({}), [position({ issuer: 'A', marketValue: 10 })], 0)).toBe(0);
  });

  it('os grupos saem do maior para o menor em módulo, com o nome do emissor', () => {
    const groups = ruleExposures(rule({}), [
      position({ issuer: 'A', issuerLabel: 'Alfa', marketValue: 5 }),
      position({ issuer: 'B', issuerLabel: 'Beta', marketValue: -9 }),
    ]);
    expect(groups.map((g) => g.label)).toEqual(['Beta', 'Alfa']);
  });
});

describe('avaliação', () => {
  it('tolerância de 0,1 p.p. nos dois sentidos', () => {
    const positions = [
      position({ issuer: 'A', marketValue: 20.1 }),
      position({ segment: 'fundos', marketValue: 49.9 }),
    ];
    const rules = [
      rule({ id: 'max' }),
      rule({ id: 'min', kind: 'segment_min', target: 'fundos', limitPct: 50, direction: 'min' }),
    ];
    expect(evaluateRules(rules, positions, 100).map((c) => c.ok)).toEqual([true, true]);
    const worse = [
      position({ issuer: 'A', marketValue: 20.11 }),
      position({ segment: 'fundos', marketValue: 49.89 }),
    ];
    expect(evaluateRules(rules, worse, 100).map((c) => c.ok)).toEqual([false, false]);
  });

  it('a regra inativa não é avaliada', () => {
    expect(evaluateRules([rule({ active: false })], [], 100)).toEqual([]);
  });
});
