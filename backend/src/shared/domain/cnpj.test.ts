import { describe, expect, it } from 'vitest';

import { cnpjDigits, formatCnpj, isValidCnpj } from './cnpj';

describe('CNPJ', () => {
  it('aceita os CNPJs reais do cadastro, com ou sem pontuação', () => {
    // FII HIGH, a gestora e o emissor dos 20 CCIs (pacote cadastro-mestre).
    for (const cnpj of ['41778415000178', '08.647.754/0001-40', '32402502000135']) {
      expect(isValidCnpj(cnpj)).toBe(true);
    }
  });

  it('recusa dígito verificador errado, tamanho errado e sequência repetida', () => {
    expect(isValidCnpj('41778415000179')).toBe(false);
    expect(isValidCnpj('4177841500017')).toBe(false);
    expect(isValidCnpj('00000000000000')).toBe(false);
    expect(isValidCnpj('')).toBe(false);
  });

  it('guarda só os dígitos e mostra com pontuação', () => {
    expect(cnpjDigits('08.647.754/0001-40')).toBe('08647754000140');
    expect(formatCnpj('08647754000140')).toBe('08.647.754/0001-40');
  });
});
