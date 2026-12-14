import { describe, expect, it } from 'vitest';

import type { PositionMovement } from '../../utils/consolidationStatement';
import { matchBoletas, suggestMovements } from '../../utils/movementSuggestions';

const position = (overrides: Partial<PositionMovement>): PositionMovement => ({
  key: 'inst-1',
  name: 'PETR4',
  block: 'acoes',
  instrumentId: 'inst-1',
  situation: 'igual',
  previousQuantity: 100,
  previousPrice: 10,
  previousValue: 1000,
  quantity: 100,
  price: 10,
  value: 1000,
  quantityEffect: 0,
  priceEffect: 0,
  otherEffect: 0,
  change: 0,
  weight: null,
  ...overrides,
});

describe('suggestMovements', () => {
  it('sugere compra quando a quantidade sobe', () => {
    const [item, ...rest] = suggestMovements([
      position({ situation: 'quantidade', quantity: 150, price: 11, value: 1650 }),
    ]);
    expect(rest).toHaveLength(0);
    expect(item).toMatchObject({
      side: 'compra',
      moved: 50,
      previousQuantity: 100,
      quantity: 150,
      price: 11,
      estimatedValue: 550,
    });
  });

  it('sugere venda quando a quantidade cai', () => {
    const [item] = suggestMovements([
      position({ situation: 'quantidade', quantity: 40, price: 10, value: 400 }),
    ]);
    expect(item).toMatchObject({ side: 'venda', moved: 60, estimatedValue: 600 });
  });

  it('lê a posição nova como compra de tudo e a encerrada como venda de tudo', () => {
    const [bought, sold] = suggestMovements([
      position({
        key: 'a',
        situation: 'nova',
        previousQuantity: null,
        previousPrice: null,
        quantity: 30,
      }),
      position({
        key: 'b',
        situation: 'encerrada',
        quantity: null,
        price: null,
        value: 0,
        previousPrice: 12,
      }),
    ]);
    expect(bought).toMatchObject({ side: 'compra', moved: 30, previousQuantity: 0 });
    expect(sold).toMatchObject({ side: 'venda', moved: 100, quantity: 0, price: 12 });
  });

  it('não sugere para variação só de preço, saldo, caixa nem posição sem quantidade', () => {
    expect(
      suggestMovements([
        position({ situation: 'preco', price: 12 }),
        position({ situation: 'saldo' }),
        position({ situation: 'igual' }),
        position({ situation: 'quantidade', block: 'caixa', quantity: 5 }),
        position({ situation: 'nova', previousQuantity: null, quantity: null }),
      ]),
    ).toEqual([]);
  });

  it('lê a posição vendida (quantidade negativa) pelo sinal', () => {
    const [item] = suggestMovements([
      position({ situation: 'quantidade', previousQuantity: -10, quantity: -4 }),
    ]);
    expect(item).toMatchObject({ side: 'compra', moved: 6 });
  });

  it('fica sem valor estimado quando não há preço', () => {
    const [item] = suggestMovements([
      position({ situation: 'quantidade', quantity: 120, price: null, previousPrice: null }),
    ]);
    expect(item.estimatedValue).toBeNull();
  });
});

describe('matchBoletas', () => {
  const [buy] = suggestMovements([position({ situation: 'quantidade', quantity: 150 })]);

  it('confere quando é o mesmo ativo, sentido e quantidade', () => {
    expect(
      matchBoletas([buy], [{ id: 'b1', side: 'compra', instrumentId: 'inst-1', quantity: 50 }]),
    ).toEqual([{ id: 'b1', situation: 'confere', suggestionKeys: ['inst-1'] }]);
  });

  it('avisa quando a quantidade da boleta é outra', () => {
    const [match] = matchBoletas(
      [buy],
      [{ id: 'b1', side: 'compra', instrumentId: 'inst-1', quantity: 20 }],
    );
    expect(match.situation).toBe('quantidade_diferente');
  });

  it('marca sem movimentação a boleta de outro sentido ou outro ativo', () => {
    const matches = matchBoletas(
      [buy],
      [
        { id: 'b1', side: 'venda', instrumentId: 'inst-1', quantity: 50 },
        { id: 'b2', side: 'compra', instrumentId: 'inst-9', quantity: 50 },
      ],
    );
    expect(matches.map((item) => item.situation)).toEqual(['sem_movimentacao', 'sem_movimentacao']);
  });
});
