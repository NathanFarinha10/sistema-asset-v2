import { describe, expect, it } from 'vitest';

import { parentProblem, shareProblem, slugFrom, uniqueSlug } from '../../utils/orgRules';

describe('onde cada unidade fica (ADR 0012)', () => {
  it('o grupo fica no topo; a gestora, no grupo; a mesa, numa área', () => {
    expect(parentProblem('grupo', null)).toBeNull();
    expect(parentProblem('grupo', 'grupo')).toMatch(/topo/);
    expect(parentProblem('gestora', 'grupo')).toBeNull();
    expect(parentProblem('mesa', 'area')).toBeNull();
  });

  it('a área fica no grupo ou numa gestora; a mesa não fica direto na gestora', () => {
    expect(parentProblem('area', 'gestora')).toBeNull();
    expect(parentProblem('area', 'grupo')).toBeNull();
    expect(parentProblem('mesa', 'gestora')).toBe('Esta unidade fica dentro de uma área.');
    expect(parentProblem('mesa', null)).toBe('Escolha onde a unidade fica.');
  });
});

describe('identificador da unidade', () => {
  it('sem acento, minúsculo e com hífen; o repetido ganha número', () => {
    expect(slugFrom('Crédito Privado & Estruturado')).toBe('credito-privado-estruturado');
    expect(slugFrom('   ')).toBe('unidade');
    expect(uniqueSlug('credito', new Set(['credito', 'credito-2']))).toBe('credito-3');
    expect(uniqueSlug('nova-mesa', new Set(['credito']))).toBe('nova-mesa');
  });
});

describe('parcelas das mesas de um fundo', () => {
  it('somam no máximo 100%; ligação sem parcela não conta', () => {
    expect(shareProblem([60, null], 40)).toBeNull();
    expect(shareProblem([60, 30], 20)).toBe(
      'As parcelas das mesas deste fundo somariam 110%: o máximo é 100%.',
    );
    expect(shareProblem([100], null)).toBeNull();
  });
});
