import { describe, expect, it } from 'vitest';

import { comparePortfolios, lineKey, type ComparableLine } from '../../utils/portfolioComparison';

const line = (over: Partial<ComparableLine> & { description: string }): ComparableLine => ({
  instrumentId: null,
  block: 'titpublico',
  quantity: null,
  unitPrice: null,
  marketValue: 0,
  ...over,
});

const byDescription = (rows: ReturnType<typeof comparePortfolios>['rows']) =>
  new Map(rows.map((r) => [r.description, r]));

describe('comparação com a carteira anterior', () => {
  it('ativo só na carteira de hoje entrou; só na anterior saiu', () => {
    const c = comparePortfolios(
      [line({ description: 'A', marketValue: 100 })],
      [line({ description: 'B', marketValue: 200 })],
    );
    const rows = byDescription(c.rows);
    expect(rows.get('A')?.category).toBe('entrou');
    expect(rows.get('B')?.category).toBe('saiu');
    expect(c.counts).toMatchObject({ entrou: 1, saiu: 1 });
  });

  it('o que saiu mantém o valor da anterior e zera o de hoje', () => {
    const c = comparePortfolios([], [line({ description: 'B', marketValue: 200 })]);
    expect(c.rows[0].current).toBeNull();
    expect(c.rows[0].previous?.value).toBe(200);
    expect(c.rows[0].valueDelta).toBe(-200);
  });

  it('o idêntico continua na lista e não vira ruído', () => {
    const same = line({ description: 'A', quantity: 10, unitPrice: 100, marketValue: 1000 });
    const c = comparePortfolios([same], [{ ...same }]);
    expect(c.rows).toHaveLength(1);
    expect(c.rows[0].category).toBe('igual');
    expect(c.counts.alterado).toBe(0);
    expect(c.totalDelta).toBe(0);
  });

  it('diz o que mudou: só o preço, só a quantidade', () => {
    const onlyPrice = comparePortfolios(
      [line({ description: 'A', quantity: 10, unitPrice: 110, marketValue: 1100 })],
      [line({ description: 'A', quantity: 10, unitPrice: 100, marketValue: 1000 })],
    );
    expect(onlyPrice.rows[0].category).toBe('alterado');
    expect(onlyPrice.rows[0].changes).toEqual(['preco', 'valor']);

    const onlyQuantity = comparePortfolios(
      [line({ description: 'A', quantity: 12, unitPrice: 100, marketValue: 1200 })],
      [line({ description: 'A', quantity: 10, unitPrice: 100, marketValue: 1000 })],
    );
    expect(onlyQuantity.rows[0].changes).toEqual(['quantidade', 'valor']);
  });

  it('a tolerância é relativa: diferença de ponto flutuante não é mudança', () => {
    const c = comparePortfolios(
      [line({ description: 'A', quantity: 10, unitPrice: 100.0000001, marketValue: 1000.000001 })],
      [line({ description: 'A', quantity: 10, unitPrice: 100, marketValue: 1000 })],
    );
    expect(c.rows[0].category).toBe('igual');
    const bigger = comparePortfolios(
      [line({ description: 'A', quantity: 10, unitPrice: 100, marketValue: 1000.5 })],
      [line({ description: 'A', quantity: 10, unitPrice: 100, marketValue: 1000 })],
      { tolerance: 1e-3 },
    );
    expect(bigger.rows[0].category).toBe('igual');
  });

  it('entradas e saídas vêm antes do resto; dentro de cada uma, a maior diferença primeiro', () => {
    const same = { quantity: 1, unitPrice: 1, marketValue: 1 };
    const c = comparePortfolios(
      [
        line({ description: 'IGUAL', ...same }),
        line({ description: 'NOVO', marketValue: 5 }),
        line({ description: 'NOVO MAIOR', marketValue: 50 }),
      ],
      [line({ description: 'IGUAL', ...same }), line({ description: 'FOI', marketValue: 9 })],
    );
    expect(c.rows.map((r) => r.description)).toEqual(['NOVO MAIOR', 'NOVO', 'FOI', 'IGUAL']);
  });

  it('carteira anterior vazia marca tudo como entrada', () => {
    const c = comparePortfolios(
      [line({ description: 'A', marketValue: 1 }), line({ description: 'B', marketValue: 2 })],
      [],
    );
    expect(c.counts.entrou).toBe(2);
    expect(c.previousTotal).toBe(0);
    expect(c.totalDelta).toBe(3);
  });

  it('dois lotes do mesmo papel somam antes de comparar (o sistema anterior perdia um)', () => {
    const c = comparePortfolios(
      [
        line({ description: 'CRI X', instrumentId: 'i1', quantity: 10, marketValue: 1000 }),
        line({ description: 'CRI X', instrumentId: 'i1', quantity: 5, marketValue: 500 }),
      ],
      [line({ description: 'CRI X', instrumentId: 'i1', quantity: 15, marketValue: 1500 })],
    );
    expect(c.rows).toHaveLength(1);
    expect(c.rows[0].current).toMatchObject({ lots: 2, quantity: 15, value: 1500 });
    expect(c.rows[0].category).toBe('igual');
  });

  it('a chave é o instrumento do cadastro; sem ele, o bloco e a descrição sem acento', () => {
    expect(lineKey(line({ description: 'x', instrumentId: 'i9' }))).toBe('i:i9');
    expect(lineKey(line({ description: 'Letra  Financeira' }))).toBe(
      lineKey(line({ description: 'LETRA FINANCEIRA' })),
    );
    expect(lineKey(line({ description: 'Caixa', block: 'caixa' }))).not.toBe(
      lineKey(line({ description: 'Caixa', block: 'titpublico' })),
    );
  });

  it('a linha de caixa que só existe numa das datas entra como qualquer outra', () => {
    const c = comparePortfolios(
      [line({ description: 'Caixa', block: 'caixa', marketValue: 100 })],
      [],
    );
    expect(c.rows[0]).toMatchObject({ description: 'Caixa', category: 'entrou' });
  });
});

describe('linhas sem nome (ISIN de preenchimento)', () => {
  it('três cotas sem identificação não se juntam numa linha só', () => {
    const c = comparePortfolios(
      [
        line({
          description: 'BR0000000000',
          block: 'cotas',
          order: 11,
          quantity: 180910,
          marketValue: 1_170_262,
        }),
        line({
          description: 'BR0000000000',
          block: 'cotas',
          order: 13,
          quantity: 60370,
          marketValue: 7_581_724,
        }),
        line({
          description: 'BR0000000000',
          block: 'cotas',
          order: 15,
          quantity: 69802,
          marketValue: 7_326_660,
        }),
      ],
      [],
    );
    expect(c.rows).toHaveLength(3);
    expect(c.counts.entrou).toBe(3);
  });

  it('a cota reconhecida pelo CNPJ se pareia com a do dia anterior e mostra a venda de 1.002 (RECD11)', () => {
    const c = comparePortfolios(
      [
        line({
          description: 'BR0000000000',
          block: 'cotas',
          instrumentId: 'recd',
          quantity: 180910,
          unitPrice: 6.46875686,
          marketValue: 1_170_262.8,
        }),
      ],
      [
        line({
          description: 'RECD11',
          block: 'cotas',
          instrumentId: 'recd',
          quantity: 181912.0000097,
          unitPrice: 5.45,
          marketValue: 991_420.4,
        }),
      ],
    );
    expect(c.rows).toHaveLength(1);
    expect(c.rows[0].description).toBe('RECD11');
    expect(c.rows[0].category).toBe('alterado');
    expect(c.rows[0].changes).toContain('quantidade');
    expect(c.rows[0].current!.quantity! - c.rows[0].previous!.quantity!).toBeCloseTo(
      -1002.0000097,
      6,
    );
  });
});

describe('variação de quantidade', () => {
  it('mostra quanto a quantidade mudou e o que isso vale ao PU, sem chamar de venda', () => {
    const c = comparePortfolios(
      [line({ description: 'VVRI11', quantity: 578313, unitPrice: 7.9, marketValue: 4_568_672.7 })],
      [
        line({
          description: 'VVRI11',
          quantity: 578328,
          unitPrice: 7.35,
          marketValue: 4_250_710.8,
        }),
      ],
    );
    expect(c.rows[0].quantityDelta).toBe(-15);
    expect(c.rows[0].quantityDeltaValue).toBeCloseTo(-118.5, 6);
  });

  it('sem quantidade dos dois lados, não há variação', () => {
    const c = comparePortfolios(
      [line({ description: 'Caixa', block: 'caixa', marketValue: 10 })],
      [line({ description: 'Caixa', block: 'caixa', marketValue: 20 })],
    );
    expect(c.rows[0].quantityDelta).toBeNull();
    expect(c.rows[0].quantityDeltaValue).toBeNull();
  });

  it('o PU varia em valor e em %, e o valor varia em % sobre o anterior', () => {
    const c = comparePortfolios(
      [line({ description: 'CRI', quantity: 10, unitPrice: 105, marketValue: 1050 })],
      [line({ description: 'CRI', quantity: 10, unitPrice: 100, marketValue: 1000 })],
    );
    expect(c.rows[0].unitPriceDelta).toBeCloseTo(5, 8);
    expect(c.rows[0].unitPriceDeltaPct).toBeCloseTo(5, 8);
    expect(c.rows[0].valueDeltaPct).toBeCloseTo(5, 8);
  });

  it('sem PU nos dois lados não há variação de PU; o que entrou não tem % de valor', () => {
    const c = comparePortfolios(
      [
        line({ description: 'Novo', unitPrice: 50, marketValue: 500 }),
        line({ description: 'Caixa', marketValue: 20 }),
      ],
      [line({ description: 'Caixa', marketValue: 10 })],
    );
    const rows = byDescription(c.rows);
    expect(rows.get('Novo')?.unitPriceDelta).toBeNull();
    expect(rows.get('Novo')?.valueDeltaPct).toBeNull();
    expect(rows.get('Caixa')?.unitPriceDeltaPct).toBeNull();
    expect(rows.get('Caixa')?.valueDeltaPct).toBeCloseTo(100, 8);
  });

  it('o que saiu varia −100% do valor', () => {
    const c = comparePortfolios([], [line({ description: 'B', marketValue: 200 })]);
    expect(c.rows[0].valueDeltaPct).toBeCloseTo(-100, 8);
  });
});
