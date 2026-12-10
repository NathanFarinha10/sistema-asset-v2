import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { isNegativeNumber, nodeText } from '@/shared/utils/negativeNumber';

describe('número negativo na célula', () => {
  it('reconhece o negativo em moeda, percentual e número', () => {
    expect(isNegativeNumber('-R$ 1.234,56')).toBe(true);
    expect(isNegativeNumber('-1,38%')).toBe(true);
    expect(isNegativeNumber('−0,18000000')).toBe(true);
    expect(isNegativeNumber(-3)).toBe(true);
  });

  it('positivo, vazio, traço de sem valor e data não são negativos', () => {
    expect(isNegativeNumber('R$ 1.234,56')).toBe(false);
    expect(isNegativeNumber('+0,07%')).toBe(false);
    expect(isNegativeNumber('—')).toBe(false);
    expect(isNegativeNumber('-')).toBe(false);
    expect(isNegativeNumber('24/09/2026')).toBe(false);
    expect(isNegativeNumber(null)).toBe(false);
    expect(isNegativeNumber(5)).toBe(false);
  });

  it('lê o texto dentro de elementos aninhados (percentual à frente do valor)', () => {
    const cell = createElement(
      'span',
      null,
      createElement('span', null, '-1,38%'),
      createElement('span', null, '-R$ 2.937,42')
    );
    expect(nodeText(cell)).toBe('-1,38%-R$ 2.937,42');
    expect(isNegativeNumber(cell)).toBe(true);
    expect(isNegativeNumber(createElement('span', null, '+0,07%', ' 0,47'))).toBe(false);
  });
});
