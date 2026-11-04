import { describe, expect, it } from 'vitest';

import { onlyDigits } from './onlyDigits';

describe('onlyDigits', () => {
  it('retorna string vazia para null, undefined ou vazio', () => {
    expect(onlyDigits(null)).toBe('');
    expect(onlyDigits(undefined)).toBe('');
    expect(onlyDigits('')).toBe('');
  });

  it('mantém uma string que já contém apenas dígitos', () => {
    expect(onlyDigits('12345678900')).toBe('12345678900');
  });

  it('remove máscara de CPF', () => {
    expect(onlyDigits('123.456.789-00')).toBe('12345678900');
  });

  it('remove máscara e espaços de telefone', () => {
    expect(onlyDigits('+55 (62) 99123-4567')).toBe('5562991234567');
  });

  it('retorna vazio quando não há nenhum dígito', () => {
    expect(onlyDigits('abc.-/')).toBe('');
  });

  it('preserva zeros à esquerda', () => {
    expect(onlyDigits('007')).toBe('007');
  });
});
