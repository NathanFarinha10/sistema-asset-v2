import { describe, expect, it } from 'vitest';

import { normalizeText } from './normalizeText';

describe('normalizeText', () => {
  it('devolve string vazia para null, undefined ou string vazia', () => {
    expect(normalizeText(null)).toBe('');
    expect(normalizeText(undefined)).toBe('');
    expect(normalizeText('')).toBe('');
  });

  it('remove acentos comuns', () => {
    expect(normalizeText('José')).toBe('jose');
    expect(normalizeText('ÁÉÍÓÚ')).toBe('aeiou');
    expect(normalizeText('ção')).toBe('cao');
    expect(normalizeText('Josè')).toBe('jose');
  });

  it('converte para caixa baixa', () => {
    expect(normalizeText('MARIA')).toBe('maria');
    expect(normalizeText('Maria Silva')).toBe('maria silva');
  });

  it('remove espaços no início e no fim mantendo os internos', () => {
    expect(normalizeText('  José da Silva  ')).toBe('jose da silva');
  });

  it('combina remoção de acentos, lowercase e trim em um único passo', () => {
    expect(normalizeText('  JOSÉ DA SILVÃO  ')).toBe('jose da silvao');
  });

  it('preserva caracteres não-latinos sem diacríticos', () => {
    expect(normalizeText('Ana 123')).toBe('ana 123');
  });
});
