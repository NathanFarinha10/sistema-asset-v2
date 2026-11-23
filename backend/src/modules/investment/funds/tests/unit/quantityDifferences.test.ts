import { describe, expect, it } from 'vitest';

import { comparePortfolios, type ComparableLine } from '../../utils/portfolioComparison';
import { groupDifferences, quantityDifferences } from '../../utils/quantityDifferences';

const line = (over: Partial<ComparableLine> & { description: string }): ComparableLine => ({
  instrumentId: null,
  block: 'acoes',
  quantity: null,
  unitPrice: null,
  marketValue: 0,
  ...over,
});

/** O DAMA em 03/11/2026 contra 24/09/2026 (as quatro reduções do sistema antigo). */
const before = [
  line({
    description: 'BRCSH4CTF005',
    instrumentId: 'a',
    quantity: 251051.67462404,
    unitPrice: 5.70691834,
    marketValue: 1_432_731.41,
  }),
  line({
    description: 'BRZAGHCTF007',
    instrumentId: 'b',
    quantity: 366038,
    unitPrice: 8.62068233,
    marketValue: 3_155_497.32,
  }),
  line({
    description: 'RECD11',
    instrumentId: 'c',
    quantity: 181912.0000097,
    unitPrice: 5.45,
    marketValue: 991_420.4,
  }),
  line({
    description: 'VVRI11',
    instrumentId: 'd',
    quantity: 578328,
    unitPrice: 7.35,
    marketValue: 4_250_710.8,
  }),
  line({
    description: 'ARRI11',
    instrumentId: 'e',
    quantity: 1268665,
    unitPrice: 4.8,
    marketValue: 6_089_592,
  }),
];
const after = [
  line({
    description: 'BRCSH4CTF005',
    instrumentId: 'a',
    quantity: 240438.992503,
    unitPrice: 5.78019395,
    marketValue: 1_382_185.67,
  }),
  line({
    description: 'BRZAGHCTF007',
    instrumentId: 'b',
    quantity: 363563,
    unitPrice: 8.54773194,
    marketValue: 3_107_639.07,
  }),
  line({
    description: 'BR0000000000',
    instrumentId: 'c',
    quantity: 180910,
    unitPrice: 6.46875686,
    marketValue: 1_170_262.8,
  }),
  line({
    description: 'VVRI11',
    instrumentId: 'd',
    quantity: 578313,
    unitPrice: 7.9,
    marketValue: 4_568_672.7,
  }),
  line({
    description: 'ARRI11',
    instrumentId: 'e',
    quantity: 1268665,
    unitPrice: 3.82,
    marketValue: 4_846_300.3,
  }),
];

describe('diferenças de quantidade entre carteiras', () => {
  const rows = comparePortfolios(after, before).rows;

  it('lista só o que mudou de quantidade (ARRI11 mudou de preço, não de quantidade)', () => {
    const items = quantityDifferences(rows);
    expect(items.map((i) => i.description)).toEqual([
      'BRCSH4CTF005',
      'BRZAGHCTF007',
      'RECD11',
      'VVRI11',
    ]);
  });

  it('são reduções, nunca "venda", e o valor aproximado bate com o sistema antigo', () => {
    const items = new Map(quantityDifferences(rows).map((i) => [i.description, i]));
    expect(items.get('BRCSH4CTF005')).toMatchObject({ direction: 'reducao' });
    expect(items.get('BRCSH4CTF005')!.quantityDelta).toBeCloseTo(-10612.682121, 6);
    expect(items.get('BRCSH4CTF005')!.approxValue).toBeCloseTo(-61343.36, 2);
    expect(items.get('BRZAGHCTF007')!.approxValue).toBeCloseTo(-21155.64, 2);
    expect(items.get('RECD11')!.quantityDelta).toBeCloseTo(-1002.0000097, 6);
    expect(items.get('RECD11')!.approxValue).toBeCloseTo(-6481.69, 2);
    expect(items.get('VVRI11')!.approxValue).toBeCloseTo(-118.5, 2);
  });

  it('o dia soma os valores aproximados e carrega a carteira anterior', () => {
    const [group] = groupDifferences([{ date: '2026-11-03', previousDate: '2026-09-24', rows }]);
    expect(group.date).toBe('2026-11-03');
    expect(group.previousDate).toBe('2026-09-24');
    expect(group.approxNet).toBeCloseTo(-61343.36 - 21155.64 - 6481.69 - 118.5, 1);
  });

  it('a soma do dia ignora o que entra ou sai por inteiro (pode ser linha sem identificação)', () => {
    const rows = comparePortfolios(
      [
        line({
          description: 'BR0000000000',
          quantity: 60370,
          unitPrice: 125.58,
          marketValue: 7_581_724,
        }),
      ],
      [
        line({
          description: 'MEZ',
          instrumentId: 'mez',
          quantity: 60370,
          unitPrice: 123.44,
          marketValue: 7_452_075,
        }),
      ],
    ).rows;
    const [group] = groupDifferences([{ date: '2026-11-03', previousDate: '2026-09-24', rows }]);
    expect(group.items.map((i) => i.presence).sort()).toEqual(['entrou', 'saiu']);
    expect(group.approxNet).toBe(0);
  });

  it('aumento de quantidade é aumento; carteira sem mudança de quantidade não vira dia', () => {
    const grown = comparePortfolios(
      [line({ description: 'X', instrumentId: 'x', quantity: 12, unitPrice: 2, marketValue: 24 })],
      [line({ description: 'X', instrumentId: 'x', quantity: 10, unitPrice: 2, marketValue: 20 })],
    ).rows;
    expect(quantityDifferences(grown)[0]).toMatchObject({ direction: 'aumento', approxValue: 4 });
    const flat = comparePortfolios(before, before).rows;
    expect(
      groupDifferences([{ date: '2026-11-04', previousDate: '2026-11-03', rows: flat }]),
    ).toEqual([]);
  });

  it('os dias vêm do mais recente para o mais antigo', () => {
    const groups = groupDifferences([
      { date: '2026-11-02', previousDate: '2026-11-01', rows },
      { date: '2026-11-04', previousDate: '2026-11-03', rows },
    ]);
    expect(groups.map((g) => g.date)).toEqual(['2026-11-04', '2026-11-02']);
  });
});

describe('ordem da comparação', () => {
  it('entre os alterados, quem mudou de quantidade vem antes de quem só mudou de preço', () => {
    const rows = comparePortfolios(after, before).rows;
    const order = rows.filter((r) => r.category === 'alterado').map((r) => r.description);
    expect(order.slice(0, 4).sort()).toEqual(['BRCSH4CTF005', 'BRZAGHCTF007', 'RECD11', 'VVRI11']);
    expect(order[4]).toBe('ARRI11');
  });
});
