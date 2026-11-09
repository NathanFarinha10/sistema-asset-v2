import { describe, expect, it } from 'vitest';

import { isStaleBase, parseAmount, stageLook, suggestFromCategory } from '../../utils/tradingView';

describe('esteira na tela', () => {
  it('o ativo sugere segmento e crédito privado; cota de FIDC sugere crédito', () => {
    expect(suggestFromCategory('cri')).toEqual({ segment: 'credito_privado', privateCredit: true });
    expect(suggestFromCategory('cota_fidc')).toEqual({ segment: 'fundos', privateCredit: true });
    expect(suggestFromCategory('cota_fii')).toEqual({ segment: 'fundos', privateCredit: false });
    expect(suggestFromCategory('desconhecida').segment).toBeNull();
  });

  it('cada etapa tem uma aparência', () => {
    const stage = { etapa: 'pretrade', exigida: true, feita: false, resultado: null };
    expect(stageLook(stage, 'pretrade', 'em_andamento')).toBe('atual');
    expect(stageLook({ ...stage, resultado: 'negativo' }, 'pretrade', 'em_andamento')).toBe(
      'negativa'
    );
    expect(stageLook({ ...stage, feita: true }, 'aprovacao', 'em_andamento')).toBe('feita');
    expect(stageLook({ ...stage, exigida: false }, null, 'em_andamento')).toBe('nao_exigida');
    expect(stageLook(stage, 'pretrade', 'cancelada')).toBe('pendente');
  });

  it('valor digitado em português ou com ponto', () => {
    expect(parseAmount('2.500.000,50')).toBe(2_500_000.5);
    expect(parseAmount('2500000.5')).toBe(2_500_000.5);
    expect(parseAmount('2.000.000')).toBe(2_000_000);
    expect(parseAmount('1.5')).toBe(1.5);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });

  it('carteira-base com mais de 5 dias é avisada', () => {
    expect(isStaleBase(46)).toBe(true);
    expect(isStaleBase(3)).toBe(false);
    expect(isStaleBase(null)).toBe(false);
  });
});
