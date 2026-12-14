import { describe, expect, it } from 'vitest';

import {
  fileSafe,
  formatBRL,
  formatCnpj,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatSignedPercent,
  toneOfSign,
} from '../../pdf/format';

const SPECIAL_SPACES = new RegExp('[\\u00a0\\u202f]');

describe('formatação do documento em PDF', () => {
  it('escreve reais em pt-BR, com o sinal antes do símbolo', () => {
    expect(formatBRL(1234567.891)).toBe('R$ 1.234.567,89');
    expect(formatBRL(-50)).toBe('−R$ 50,00');
    expect(formatBRL(0)).toBe('R$ 0,00');
  });

  it('número ausente vira travessão, nunca "NaN" nem zero', () => {
    expect(formatBRL(null)).toBe('—');
    expect(formatBRL(undefined)).toBe('—');
    expect(formatBRL(Number.NaN)).toBe('—');
    expect(formatPercent(null)).toBe('—');
    expect(formatNumber(null)).toBe('—');
    expect(formatSignedPercent(null)).toBe('—');
  });

  it('não deixa espaço especial no texto (a fonte do PDF não tem o glifo)', () => {
    expect(formatBRL(1000)).not.toMatch(SPECIAL_SPACES);
    expect(formatNumber(1234.5, 2)).not.toMatch(SPECIAL_SPACES);
  });

  it('percentual e número com as casas pedidas', () => {
    expect(formatPercent(12.3)).toBe('12,30%');
    expect(formatPercent(12.345, 1)).toBe('12,3%');
    expect(formatNumber(6.410854, 6)).toBe('6,410854');
  });

  it('percentual com sinal explícito', () => {
    expect(formatSignedPercent(1.2)).toBe('+1,20%');
    expect(formatSignedPercent(-0.4)).toBe('−0,40%');
    expect(formatSignedPercent(0)).toBe('0,00%');
  });

  it('data ISO vira dd/mm/aaaa', () => {
    expect(formatDate('2026-12-08')).toBe('08/12/2026');
    expect(formatDate('2026-12-08T10:00:00.000Z')).toBe('08/12/2026');
    expect(formatDate(null)).toBe('—');
    expect(formatDate('')).toBe('—');
  });

  it('data e hora no fuso de São Paulo', () => {
    expect(formatDateTime(new Date('2026-12-15T17:30:00.000Z'))).toBe('15/12/2026 14:30');
  });

  it('CNPJ com 14 dígitos ganha a máscara; o resto volta como veio', () => {
    expect(formatCnpj('41778415000178')).toBe('41.778.415/0001-78');
    expect(formatCnpj('41.778.415/0001-78')).toBe('41.778.415/0001-78');
    expect(formatCnpj('123')).toBe('123');
    expect(formatCnpj(null)).toBe('—');
  });

  it('o tom segue o sinal; zero e ausente são neutros', () => {
    expect(toneOfSign(1)).toBe('positive');
    expect(toneOfSign(-1)).toBe('negative');
    expect(toneOfSign(0)).toBe('neutral');
    expect(toneOfSign(null)).toBe('neutral');
  });

  it('nome de arquivo sem acento, espaço nem símbolo', () => {
    expect(fileSafe('FII Único — São João/Ação')).toBe('FII_Unico_Sao_Joao_Acao');
    expect(fileSafe('a'.repeat(200))).toHaveLength(80);
  });
});
