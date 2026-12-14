import { describe, expect, it } from 'vitest';

import type { DayPortfolio } from '../../schemas/funds.schemas';
import {
  COST_STATUS_REASONS,
  costExplanation,
  totalResultValue,
} from '../../utils/dayPortfolioCost';

type Line = DayPortfolio['linhas'][number];

const line = (over: Partial<Line>): Line => ({
  ordem: 1,
  bloco: 'acoes',
  classe_ativo: null,
  descricao: 'ARRI11',
  codigo: 'ARRI11',
  isin: null,
  emissor_cnpj: null,
  indexador: null,
  taxa: null,
  vencimento: null,
  quantidade: 100,
  pu: 12,
  valor: 1_200,
  pct_pl: 1,
  pdd_pct: null,
  pdd_valor: null,
  custo_medio: 10,
  custo_total: 1_000,
  rentabilidade_acumulada_pct: 20,
  resultado_acumulado: 200,
  custo_situacao: 'calculado',
  custo_base: 'primeira_carteira',
  custo_desde: '2026-01-05',
  operacao: 'C',
  instrumento_id: 'i1',
  ...over,
});

describe('explicação do custo da posição', () => {
  it('com custo, diz o custo médio, desde quando e de onde partiu', () => {
    expect(costExplanation(line({}))).toBe(
      'Custo médio de 10,000000 por unidade desde 05/01/2026, partindo do PU da primeira carteira publicada com o ativo.'
    );
  });

  it('o preço médio informado pelo analista tem a sua frase', () => {
    expect(costExplanation(line({ custo_base: 'preco_medio_informado' }))).toContain(
      'do preço médio informado pelo analista'
    );
  });

  it('cada base de custo tem a sua frase', () => {
    expect(costExplanation(line({ custo_base: 'pu_de_compra' }))).toContain(
      'do PU de compra do arquivo'
    );
    expect(costExplanation(line({ custo_base: 'movimentacao' }))).toContain(
      'do preço da compra confirmada'
    );
  });

  it('sem custo, diz a razão e não inventa número', () => {
    const r = costExplanation(
      line({ custo_situacao: 'quantidade_nao_explicada', custo_medio: null })
    );
    expect(r).toBe(COST_STATUS_REASONS.quantidade_nao_explicada);
    expect(r).toContain('sem compra, venda ou evento decidido');
  });

  it('toda situação sem custo tem razão escrita', () => {
    const reasons = Object.entries(COST_STATUS_REASONS).filter(([k]) => k !== 'calculado');
    expect(reasons.every(([, text]) => text.length > 10)).toBe(true);
  });
});

describe('cartão Resultado Acumulado Total', () => {
  const summary = (over: Partial<DayPortfolio['resultado_acumulado']>) => ({
    versao: '1.0.0',
    total: -6_190_247.76,
    ativos_com_custo: 3,
    ativos_aplicaveis: 14,
    completo: false,
    ...over,
  });

  it('mostra a soma dos ativos que têm custo, com o sinal', () => {
    const value = totalResultValue(summary({}));
    expect(value).toContain('6.190.247,76');
    expect(value.startsWith('-') || value.startsWith('−')).toBe(true);
  });

  it('a soma completa é só o valor', () => {
    expect(
      totalResultValue(summary({ ativos_com_custo: 14, completo: true, total: 500 }))
    ).toContain('500,00');
  });

  it('sem nenhum ativo com custo, o cartão não mostra zero', () => {
    expect(totalResultValue(summary({ ativos_com_custo: 0, total: 0 }))).toBe('—');
    expect(
      totalResultValue(summary({ ativos_com_custo: 0, ativos_aplicaveis: 0, completo: true }))
    ).toBe('—');
  });
});
