import { describe, expect, it } from 'vitest';

import {
  barWidth,
  formatPct,
  liquidityChip,
  runSummary,
  signedCurrency,
  signedPct,
} from '../../utils/risk';

describe('formatação de percentuais', () => {
  it('usa vírgula e a quantidade de casas pedida, sem multiplicar por 100', () => {
    expect(formatPct(0.16, 2)).toBe('0,16%');
    expect(formatPct(19.6)).toBe('19,6%');
    expect(formatPct(120.5, 1)).toBe('120,5%');
  });

  it('mostra traço quando não há número', () => {
    expect(formatPct(null)).toBe('—');
    expect(formatPct(undefined, 2)).toBe('—');
  });
});

describe('sinal do resultado', () => {
  it('perda leva menos, ganho leva mais e zero fica sem sinal', () => {
    expect(signedPct(-13.7)).toBe('−13,7%');
    expect(signedPct(2, 2)).toBe('+2,00%');
    expect(signedPct(0)).toBe('0,0%');
    expect(signedPct(null)).toBe('—');
  });

  it('a moeda leva o sinal antes do símbolo', () => {
    expect(signedCurrency(-5200000).startsWith('−R$')).toBe(true);
    expect(signedCurrency(100).startsWith('+R$')).toBe(true);
    expect(signedCurrency(0).startsWith('R$')).toBe(true);
    expect(signedCurrency(undefined)).toBe('—');
  });

  it('a barra nunca passa da caixa nem fica negativa', () => {
    expect(barWidth(150)).toBe(100);
    expect(barWidth(-5)).toBe(0);
    expect(barWidth(null)).toBe(0);
    expect(barWidth(42.5)).toBe(42.5);
  });
});

describe('avaliar agora', () => {
  it('a frase conta fundos, cenários e fundos sem carteira', () => {
    expect(runSummary({ avaliados: 10, sem_carteira: 0, cenarios: 2 })).toBe(
      '10 fundos avaliados, 2 cenários usados.'
    );
    expect(runSummary({ avaliados: 9, sem_carteira: 1, cenarios: 2 })).toContain('1 sem carteira');
  });
});

describe('liquidez no resumo', () => {
  it('sem avaliação não vira número', () => {
    expect(liquidityChip(null).label).toBe('sem avaliação de liquidez');
  });

  it('pressão tem terracota e cadastro incompleto tem terracota suave', () => {
    expect(liquidityChip({ cobertura: 'avaliada', sob_pressao: true }).tone).toBe('alert');
    expect(liquidityChip({ cobertura: 'nao_avaliada' }).tone).toBe('soft');
    expect(liquidityChip({ cobertura: 'avaliada' }).tone).toBe('neutral');
  });
});
