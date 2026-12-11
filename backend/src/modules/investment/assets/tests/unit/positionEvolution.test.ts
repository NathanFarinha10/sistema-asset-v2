import { describe, expect, it } from 'vitest';

import { positionEvolution } from '../../utils/positionEvolution';

// Da mais nova para a mais antiga, como o repositório entrega.
const positions = [
  { id: 'a3', fundId: 'F1', classId: 'A', date: '2026-03-10' },
  { id: 'b2', fundId: 'F2', classId: 'B', date: '2026-02-05' },
  { id: 'a2', fundId: 'F1', classId: 'A', date: '2026-02-20' },
  { id: 'a1', fundId: 'F1', classId: 'A', date: '2026-01-20' },
];

const line = (
  positionId: string,
  quantity: number | null,
  unitPrice: number | null,
  marketValue: number,
  exposure = 'propria',
) => ({ positionId, quantity, unitPrice, marketValue, exposure });

describe('evolução da posição de um ativo', () => {
  it('soma a posição própria de cada data, com PU médio e fundos', () => {
    const lines = [
      line('a1', 100, 10, 1000),
      line('a2', 100, 11, 1100),
      line('b2', 50, 11, 550),
      line('a3', 100, 12, 1200),
    ];
    const series = positionEvolution(positions, lines, ['2026-01-31', '2026-02-28', '2026-03-31']);
    expect(series.map((p) => [p.date, p.value, p.quantity, p.unitPrice, p.funds])).toEqual([
      ['2026-01-31', 1000, 100, 10, 1],
      ['2026-02-28', 1650, 150, 11, 2],
      ['2026-03-31', 1750, 150, 1750 / 150, 2],
    ]);
  });

  it('a variação se divide em efeito de quantidade e efeito de preço, e os dois somam o valor', () => {
    const lines = [line('a1', 100, 10, 1000), line('a2', 150, 12, 1800)];
    const [first, second] = positionEvolution(positions, lines, ['2026-01-31', '2026-02-28']);
    expect(first.change).toBeNull();
    expect(second.change?.value).toBe(800);
    expect(second.change?.pct).toBe(0.8);
    // (150 − 100) × 10 = 500 pela quantidade; (12 − 10) × 150 = 300 pelo preço.
    expect(second.change?.quantityEffect).toBe(500);
    expect(second.change?.priceEffect).toBe(300);
    expect((second.change?.quantityEffect ?? 0) + (second.change?.priceEffect ?? 0)).toBe(800);
  });

  it('só soma a exposição própria: a participação intra-fundo fica fora', () => {
    const lines = [line('a1', 100, 10, 1000), line('a1', 40, 10, 400, 'participacao_intra_fundo')];
    const [point] = positionEvolution(positions, lines, ['2026-01-31']);
    expect(point.value).toBe(1000);
    expect(point.quantity).toBe(100);
  });

  it('sem quantidade em alguma posição, não há quantidade, PU nem divisão do efeito', () => {
    const lines = [line('a1', 100, 10, 1000), line('a2', null, null, 1100)];
    const [, second] = positionEvolution(positions, lines, ['2026-01-31', '2026-02-28']);
    expect(second.quantity).toBeNull();
    expect(second.unitPrice).toBeNull();
    expect(second.change?.value).toBe(100);
    expect(second.change?.quantityEffect).toBeNull();
    expect(second.change?.priceEffect).toBeNull();
  });

  it('antes da primeira posição não há série, e a saída aparece com valor zero', () => {
    const lines = [line('a1', 100, 10, 1000)];
    // Em fevereiro a classe A segue na carteira a2, que já não traz o ativo.
    const series = positionEvolution(positions, lines, ['2025-12-31', '2026-01-31', '2026-02-28']);
    expect(series.map((p) => [p.date, p.value, p.funds])).toEqual([
      ['2026-01-31', 1000, 1],
      ['2026-02-28', 0, 0],
    ]);
    expect(series[1].change?.value).toBe(-1000);
    expect(series[1].change?.pct).toBe(-1);
    expect(series[1].change?.quantityEffect).toBeNull();
  });

  it('sem nenhuma linha do ativo, a série é vazia', () => {
    expect(positionEvolution(positions, [], ['2026-01-31', '2026-02-28'])).toEqual([]);
  });
});
