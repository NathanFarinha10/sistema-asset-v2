import { describe, expect, it } from 'vitest';

import { cn } from '@/shared/utils/cn';
import {
  EMPTY_VALUE,
  formatCnpj,
  formatCurrency,
  formatDate,
  formatMillions,
  formatNumber,
  formatPercent,
} from '@/shared/utils/format';
import { toSlug } from '@/shared/utils/slug';

// Intl usa espaço não separável entre "R$" e o número.
const normalizeSpaces = (text: string) => text.replace(/\s/g, ' ');

describe('formatação de números', () => {
  it('mostra "—" quando o dado não existe, nunca zero', () => {
    expect(formatNumber(null)).toBe(EMPTY_VALUE);
    expect(formatCurrency(undefined)).toBe(EMPTY_VALUE);
    expect(formatPercent(Number.NaN)).toBe(EMPTY_VALUE);
    expect(formatDate(null)).toBe(EMPTY_VALUE);
  });

  it('formata em pt-BR', () => {
    expect(formatNumber(1234567.891, 2)).toBe('1.234.567,89');
    expect(normalizeSpaces(formatCurrency(1500.5))).toBe('R$ 1.500,50');
    expect(formatMillions(467_800_000)).toBe('R$ 467,8 mi');
  });

  it('percentual leva sinal, não cor', () => {
    expect(formatPercent(-0.257, 1)).toBe('-25,7%');
    expect(formatPercent(0.202, 1, true)).toBe('+20,2%');
    expect(formatPercent(0.202, 1)).toBe('20,2%');
  });

  it('data ISO vira DD/MM/AAAA sem deslocar o dia', () => {
    expect(formatDate('2026-09-30')).toBe('30/09/2026');
    expect(formatDate('30/09/2026')).toBe(EMPTY_VALUE);
  });
});

describe('toSlug', () => {
  it('tira acento, pontuação e caixa', () => {
    expect(toSlug('Posição do dia')).toBe('posicao-do-dia');
    expect(toSlug('Execução 9.514 (CCI)')).toBe('execucao-9-514-cci');
    expect(toSlug('Subordinação e covenants (FIDC)')).toBe('subordinacao-e-covenants-fidc');
  });
});

describe('cn', () => {
  it('ignora classes condicionais falsas', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b');
  });
});

describe('formatCnpj', () => {
  it('ganha máscara só quando tem 14 dígitos', () => {
    expect(formatCnpj('41778415000178')).toBe('41.778.415/0001-78');
    expect(formatCnpj(null)).toBeNull();
    expect(formatCnpj('123')).toBe('123');
  });
});
