import { describe, expect, it } from 'vitest';

import type { ComparisonRow } from '../../schemas/funds.schemas';
import {
  byComparisonValueDesc,
  filterComparison,
  fundsRateLabel,
  monthOf,
} from '../../utils/portfolioTools';

const row = (categoria: ComparisonRow['categoria'], chave: string): ComparisonRow => ({
  chave,
  descricao: chave,
  instrumento_id: null,
  categoria,
  mudancas: categoria === 'alterado' ? ['valor'] : [],
  hoje: null,
  anterior: null,
  variacao_valor: 0,
  variacao_valor_pct: null,
  variacao_pu: null,
  variacao_pu_pct: null,
  variacao_quantidade: null,
  valor_da_variacao_quantidade: null,
});

describe('ferramentas da carteira do fundo', () => {
  const rows = [row('entrou', 'a'), row('saiu', 'b'), row('alterado', 'c'), row('igual', 'd')];

  it('"o que mudou" tira o idêntico; "todos" o devolve', () => {
    expect(filterComparison(rows, 'mudou').map((r) => r.chave)).toEqual(['a', 'b', 'c']);
    expect(filterComparison(rows, 'todos')).toHaveLength(4);
  });

  it('cada categoria tem o seu filtro, e a ordem da API é mantida', () => {
    expect(filterComparison(rows, 'entrou').map((r) => r.chave)).toEqual(['a']);
    expect(filterComparison(rows, 'saiu').map((r) => r.chave)).toEqual(['b']);
    expect(filterComparison(rows, 'alterado').map((r) => r.chave)).toEqual(['c']);
  });

  it('a ordem de leitura vai do maior valor ao menor; o que saiu vale o da anterior', () => {
    const side = (valor: number) => ({ lotes: 1, quantidade: null, pu: null, valor });
    const sized = [
      { ...row('alterado', 'pequeno'), hoje: side(10), anterior: side(9) },
      { ...row('saiu', 'saiu-grande'), anterior: side(500) },
      { ...row('entrou', 'medio'), hoje: side(100) },
    ];
    expect(byComparisonValueDesc(sized).map((r) => r.chave)).toEqual([
      'saiu-grande',
      'medio',
      'pequeno',
    ]);
    expect(sized.map((r) => r.chave)).toEqual(['pequeno', 'saiu-grande', 'medio']);
  });

  it('a taxa em % ao ano: três casas na conferência, sinal na diferença, traço sem valor', () => {
    expect(fundsRateLabel(0.995, 3)).toBe('0,995%');
    expect(fundsRateLabel(-1.055, 3, true)).toBe('-1,055%');
    expect(fundsRateLabel(0.2, 3, true)).toBe('+0,200%');
    expect(fundsRateLabel(null)).toBe('—');
  });

  it('a competência de uma data', () => {
    expect(monthOf('2026-08-31')).toBe('2026-08');
  });
});
