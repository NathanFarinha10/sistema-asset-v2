import { describe, expect, it } from 'vitest';

import {
  holidayOrigin,
  parseYear,
  pointDate,
  sourceLabel,
  weekdayName,
} from '../../utils/references';

describe('parseYear', () => {
  it('aceita um ano de quatro dígitos', () => {
    expect(parseYear('2026', 2025)).toBe(2026);
  });
  it('cai no padrão quando o valor é inválido ou fora da faixa', () => {
    expect(parseYear(null, 2025)).toBe(2025);
    expect(parseYear('abc', 2025)).toBe(2025);
    expect(parseYear('26', 2025)).toBe(2025);
    expect(parseYear('1800', 2025)).toBe(2025);
  });
});

describe('weekdayName', () => {
  it('dá o dia da semana sem deslocar por fuso', () => {
    expect(weekdayName('2026-01-01')).toBe('quinta');
    expect(weekdayName('2026-11-15')).toBe('domingo');
  });
  it('devolve vazio para data inválida', () => {
    expect(weekdayName('lixo')).toBe('');
  });
});

describe('sourceLabel', () => {
  it('junta o número do SGS à fonte', () => {
    expect(sourceLabel('BCB SGS', 12)).toBe('BCB SGS nº 12');
    expect(sourceLabel('Manual', null)).toBe('Manual');
  });
});

describe('pointDate', () => {
  it('mostra o mês do índice mensal e o dia dos demais', () => {
    expect(pointDate('inflacao_mensal', '2026-10-01')).toBe('10/2026');
    expect(pointDate('taxa_diaria', '2026-10-05')).toBe('05/10/2026');
  });
});

describe('holidayOrigin', () => {
  it('distingue o calculado do lançado', () => {
    expect(holidayOrigin('anbima', null, null)).toBe('ANBIMA (calculado)');
    expect(holidayOrigin('lancado', 'Fulano', '2026-03-04T12:00:00Z')).toBe(
      'Lançado por Fulano em 04/03'
    );
  });
});
