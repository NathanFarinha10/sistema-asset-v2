import { describe, expect, it } from 'vitest';

import type { AumEvolution } from '../../schemas/house.schemas';
import { managerChart, managerConcentration, totalPoints } from '../../utils/evolutionView';

const gestoras = [
  { chave: 'A', nome: 'High Asset', aum: 180, aum_12_meses_antes: 100, variacao_12_meses_pct: 80 },
  {
    chave: 'B',
    nome: 'High Gestão',
    aum: 20,
    aum_12_meses_antes: null,
    variacao_12_meses_pct: null,
  },
  { chave: 'C', nome: 'Outra', aum: 5, aum_12_meses_antes: 5, variacao_12_meses_pct: 0 },
];

const evolution: AumEvolution = {
  data: '2026-12-09',
  gestora: null,
  aum: 205,
  aum_12_meses_antes: 105,
  pontos: [
    { data: '2026-10-31', aum: null, por_gestora: {} },
    { data: '2026-11-30', aum: 200, por_gestora: { A: 175, B: 20, C: 5 } },
    { data: '2026-12-09', aum: 205, por_gestora: { A: 180, B: 20, C: 5 } },
  ],
  gestoras,
};

describe('evolução do AUM para os gráficos', () => {
  it('a série do total pula o mês sem AUM', () => {
    expect(totalPoints(evolution)).toEqual([
      { data: '2026-11-30', value: 200 },
      { data: '2026-12-09', value: 205 },
    ]);
  });

  it('sem passar do limite, cada gestora é uma série', () => {
    const chart = managerChart(evolution);
    expect(chart.series.map((s) => s.key)).toEqual(['A', 'B', 'C']);
    expect(chart.points[2].values).toEqual({ A: 180, B: 20, C: 5 });
  });

  it('acima do limite, as menores viram "Outras gestoras", somadas', () => {
    const chart = managerChart(evolution, 2);
    expect(chart.series.map((s) => s.label)).toEqual([
      'High Asset',
      'High Gestão',
      'Outras gestoras',
    ]);
    expect(chart.points[1].values).toEqual({ A: 175, B: 20, outras: 5 });
  });
});

describe('concentração por gestora', () => {
  it('traz a maior e a soma das três maiores', () => {
    const c = managerConcentration([
      { chave: 'a', nome: 'A', valor: 10, quantidade: 1, pct: 10 },
      { chave: 'b', nome: 'B', valor: 50, quantidade: 1, pct: 50 },
      { chave: 'c', nome: 'C', valor: 30, quantidade: 1, pct: 30 },
      { chave: 'd', nome: 'D', valor: 10, quantidade: 1, pct: 10 },
    ]);
    expect(c.largest).toEqual({ name: 'B', pct: 50 });
    expect(c.topThreePct).toBe(90);
    expect(c.count).toBe(4);
  });

  it('sem gestoras, não há maior', () => {
    expect(managerConcentration([])).toEqual({ largest: null, topThreePct: 0, count: 0 });
  });
});
