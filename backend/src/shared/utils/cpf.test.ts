import { describe, expect, it } from 'vitest';

import { cpfSchema } from './cpf';

describe('cpfSchema', () => {
  it('aceita um CPF de 11 dígitos', () => {
    expect(cpfSchema.parse('12345678900')).toBe('12345678900');
  });

  it('aceita um CNPJ de 14 dígitos', () => {
    expect(cpfSchema.parse('12345678000199')).toBe('12345678000199');
  });

  it('remove a máscara de CPF', () => {
    expect(cpfSchema.parse('123.456.789-00')).toBe('12345678900');
  });

  it('remove a máscara de CNPJ', () => {
    expect(cpfSchema.parse('12.345.678/0001-99')).toBe('12345678000199');
  });

  it('rejeita documento com quantidade de dígitos diferente de CPF ou CNPJ', () => {
    expect(() => cpfSchema.parse('123456789')).toThrow();
    expect(() => cpfSchema.parse('123456789012')).toThrow();
    expect(() => cpfSchema.parse('123456789000199')).toThrow();
  });

  it('rejeita string vazia e string sem dígitos', () => {
    expect(() => cpfSchema.parse('')).toThrow();
    expect(() => cpfSchema.parse('abc.-/')).toThrow();
  });
});
