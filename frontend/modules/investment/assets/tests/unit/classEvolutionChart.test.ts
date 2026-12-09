import { describe, expect, it } from 'vitest';

import { classEvolutionChart } from '../../utils/classEvolutionChart';

const evolution = {
  data: '2026-12-09',
  pontos: [
    {
      data: '2026-10-31',
      classes_ativo: [
        { classe_ativo: 'reais', nome: 'Ativos reais', valor: 100 },
        { classe_ativo: 'acoes', nome: 'Ações', valor: 20 },
      ],
    },
    {
      data: '2026-11-30',
      classes_ativo: [
        { classe_ativo: 'acoes', nome: 'Ações', valor: 90 },
        { classe_ativo: 'reais', nome: 'Ativos reais', valor: 80 },
        { classe_ativo: 'credito', nome: 'Crédito privado', valor: 10 },
      ],
    },
  ],
};

describe('série da exposição por classe de ativo', () => {
  const chart = classEvolutionChart(evolution);

  it('ordena as classes da maior para a menor pelo valor mais recente', () => {
    expect(chart.series.map((s) => s.key)).toEqual(['acoes', 'reais', 'credito']);
    expect(chart.series[0].label).toBe('Ações');
  });

  it('traz um ponto por mês, com o valor de cada classe pela chave', () => {
    expect(chart.points).toHaveLength(2);
    expect(chart.points[0]).toEqual({
      data: '2026-10-31',
      values: { reais: 100, acoes: 20 },
    });
  });

  it('sem pontos, nada a desenhar', () => {
    expect(classEvolutionChart({ data: '2026-12-09', pontos: [] })).toEqual({
      series: [],
      points: [],
    });
  });
});
