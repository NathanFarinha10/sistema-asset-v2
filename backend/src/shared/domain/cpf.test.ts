import { describe, expect, it } from 'vitest';

import { cpfDigits, formatCpf, isValidCpf, maskCpf } from './cpf';

describe('CPF', () => {
  it('aceita o CPF com os verificadores certos, com ou sem pontuação', () => {
    expect(isValidCpf('52998224725')).toBe(true);
    expect(isValidCpf('529.982.247-25')).toBe(true);
  });

  it('recusa verificador errado, sequência repetida e tamanho errado', () => {
    expect(isValidCpf('52998224724')).toBe(false);
    expect(isValidCpf('11111111111')).toBe(false);
    expect(isValidCpf('5299822472')).toBe(false);
  });

  it('formata e mascara', () => {
    expect(cpfDigits('529.982.247-25')).toBe('52998224725');
    expect(formatCpf('52998224725')).toBe('529.982.247-25');
    expect(maskCpf('52998224725')).toBe('***.982.247-**');
  });
});
