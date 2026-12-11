import { describe, expect, it } from 'vitest';

import {
  barWidth,
  buildEndDate,
  buildScenarioBody,
  formatPct,
  initialScenarioForm,
  liquidityChip,
  parseDecimal,
  runSummary,
  shocksSummary,
  signedCurrency,
  signedPct,
  validateShock,
} from '../../utils/risk';

const categories = [
  { id: 'acao', nome: 'Ação' },
  { id: 'cota_fii', nome: 'Cota de FII' },
  { id: 'cdb', nome: 'CDB' },
];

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

describe('choque', () => {
  it('vale de −100 a 1000', () => {
    expect(validateShock(-100)).toBeNull();
    expect(validateShock(1000)).toBeNull();
    expect(validateShock(0)).toBeNull();
    expect(validateShock(-100.1)).not.toBeNull();
    expect(validateShock(1000.5)).not.toBeNull();
  });

  it('lê número em pt-BR e recusa texto', () => {
    expect(parseDecimal('-30,5')).toBe(-30.5);
    expect(parseDecimal('−30')).toBe(-30);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
  });

  it('resume a lista curta de choques', () => {
    const shocks = [
      { categoria: 'acao', categoria_nome: 'Ação', choque_pct: -30 },
      { categoria: 'cota_fii', categoria_nome: 'Cota de FII', choque_pct: -20 },
      { categoria: 'x', categoria_nome: null, choque_pct: 5.5 },
    ];
    expect(shocksSummary(shocks)).toBe('Ação −30%, Cota de FII −20%, x +5,5%');
    expect(shocksSummary(shocks, 2)).toBe('Ação −30%, Cota de FII −20%…');
  });
});

describe('corpo do cenário', () => {
  const filled = () => ({
    ...initialScenarioForm('2026-11-13'),
    name: '  Crise  ',
    description: 'Queda forte',
    owner: 'Risco',
  });

  it('manda só as categorias preenchidas', () => {
    const result = buildScenarioBody(
      { ...filled(), shocks: { acao: '-30', cota_fii: '-20,5', cdb: '  ' } },
      categories
    );
    expect(result).toEqual({
      ok: true,
      body: {
        nome: 'Crise',
        descricao: 'Queda forte',
        choques: { acao: -30, cota_fii: -20.5 },
        dono: 'Risco',
        vigencia_desde: '2026-11-13',
      },
    });
  });

  it('exige ao menos um choque', () => {
    const result = buildScenarioBody(filled(), categories);
    expect(result).toEqual({
      ok: false,
      message: 'Informe o choque de ao menos uma categoria.',
    });
  });

  it('recusa choque fora da faixa e texto que não é número', () => {
    const outOfRange = buildScenarioBody({ ...filled(), shocks: { acao: '-101' } }, categories);
    expect(outOfRange.ok).toBe(false);
    const text = buildScenarioBody({ ...filled(), shocks: { acao: 'muito' } }, categories);
    expect(text).toEqual({ ok: false, message: 'O choque de Ação precisa ser um número.' });
  });

  it('exige nome, descrição e dono, como a API', () => {
    const result = buildScenarioBody(
      { ...filled(), name: ' ', shocks: { acao: '-10' } },
      categories
    );
    expect(result).toEqual({
      ok: false,
      message: 'Dê um nome ao cenário (ao menos 3 caracteres).',
    });
    const shortDescription = buildScenarioBody(
      { ...filled(), description: 'Curta', shocks: { acao: '-10' } },
      categories
    );
    expect(shortDescription).toEqual({
      ok: false,
      message: 'Descreva o cenário em pelo menos 10 caracteres.',
    });
    const noOwner = buildScenarioBody(
      { ...filled(), owner: '', shocks: { acao: '-10' } },
      categories
    );
    expect(noOwner).toEqual({
      ok: false,
      message: 'Diga quem responde pelos números (ao menos 3 caracteres).',
    });
  });
});

describe('encerrar cenário', () => {
  it('pede uma data válida', () => {
    expect(buildEndDate('2026-11-13')).toEqual({ ok: true, date: '2026-11-13' });
    expect(buildEndDate('')).toEqual({ ok: false, message: 'Informe uma data válida.' });
  });
});
