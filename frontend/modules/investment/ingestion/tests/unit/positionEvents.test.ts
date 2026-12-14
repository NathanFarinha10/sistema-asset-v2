import { describe, expect, it } from 'vitest';

import {
  decisionProblem,
  EVENT_OPTIONS,
  eventsFor,
  suggestedFactor,
} from '../../utils/positionEvents';

describe('eventos de posição', () => {
  it('só oferece os eventos que cabem no sentido da quantidade', () => {
    expect(eventsFor('venda', 100, 10)).toEqual([
      'vencimento',
      'amortizacao',
      'grupamento',
      'outro',
    ]);
    expect(eventsFor('compra', 100, 300)).toEqual(['bonificacao', 'desdobramento', 'outro']);
  });

  it('posição nova só admite outro evento, e posição encerrada não tem fator', () => {
    expect(eventsFor('compra', 0, 50)).toEqual(['outro']);
    expect(eventsFor('venda', 50, 0)).toEqual(['vencimento', 'amortizacao', 'outro']);
  });

  it('sugere o fator pelas quantidades lidas, só onde ele existe', () => {
    expect(suggestedFactor('grupamento', 100, 10)).toBe(10);
    expect(suggestedFactor('desdobramento', 100, 300)).toBe(3);
    expect(suggestedFactor('vencimento', 100, 0)).toBeUndefined();
    expect(suggestedFactor('grupamento', 10, 100)).toBeUndefined();
    expect(suggestedFactor('desdobramento', 0, 100)).toBeUndefined();
  });

  it('só o grupamento e o desdobramento pedem fator; só o vencimento e a amortização, valor', () => {
    expect(
      Object.entries(EVENT_OPTIONS)
        .filter(([, option]) => option.factor)
        .map(([kind]) => kind)
    ).toEqual(['grupamento', 'desdobramento']);
    expect(
      Object.entries(EVENT_OPTIONS)
        .filter(([, option]) => option.amount)
        .map(([kind]) => kind)
    ).toEqual(['vencimento', 'amortizacao']);
  });

  it('aponta o que falta na decisão', () => {
    expect(decisionProblem(undefined)).toBe('Falta decidir.');
    expect(decisionProblem({ chave: 'a', decisao: 'movimentacao' })).toBeNull();
    expect(decisionProblem({ chave: 'a', decisao: 'evento' })).toBe('Escolha qual foi o evento.');
    expect(decisionProblem({ chave: 'a', decisao: 'evento', evento: 'grupamento' })).toBe(
      'Informe o fator.'
    );
    expect(decisionProblem({ chave: 'a', decisao: 'evento', evento: 'outro' })).toBe(
      'Explique o evento na nota.'
    );
    expect(
      decisionProblem({ chave: 'a', decisao: 'evento', evento: 'grupamento', fator: 10 })
    ).toBeNull();
    expect(decisionProblem({ chave: 'a', decisao: 'evento', evento: 'vencimento' })).toBeNull();
  });
});
