import { describe, expect, it } from 'vitest';

import { groupProvisions, markNewProvisions, plIdentity } from '../../utils/dayPortfolio';

describe('identidade do PL', () => {
  it('ativos + a receber − a pagar = PL (DAMA, demonstração de 05/2026)', () => {
    const r = plIdentity({
      totalAssets: 41_277_977.36,
      receivables: 13_789.57,
      payables: 102_378.6,
      netAssets: 41_189_388.33,
    });
    expect(r.closes).toBe(true);
    expect(r.difference).toBeCloseTo(0, 2);
  });

  it('sem a receber nem a pagar, contam zero; a diferença aparece, não é corrigida', () => {
    const r = plIdentity({ totalAssets: 100, receivables: null, payables: null, netAssets: 90 });
    expect(r).toMatchObject({ receivables: 0, payables: 0, difference: 10, closes: false });
  });
});

describe('provisões novas (pacote pagina-fundo, regra 8)', () => {
  const p = (code: string, direction: string) => ({ code, direction, date: null, value: 1 });

  it('nova é a que não existia na carteira anterior, por código e sentido', () => {
    const r = markNewProvisions([p('999', 'D'), p('999', 'C'), p('1', 'D')], [p('999', 'D')]);
    expect(r.map((x) => x.isNew)).toEqual([false, true, true]);
  });

  it('sem carteira anterior, nenhuma é nova', () => {
    expect(markNewProvisions([p('1', 'D')], null)[0].isNew).toBe(false);
  });
});

describe('provisões por código e sentido', () => {
  const p = (code: string, direction: string, value: number, isNew = false) => ({
    code,
    direction,
    date: null,
    value,
    isNew,
  });

  it('soma por código e sentido, a pagar antes de a receber, o maior valor primeiro', () => {
    const groups = groupProvisions([
      p('21', 'C', 800_000),
      p('34', 'D', 33_609.2, true),
      p('34', 'D', 1_000),
      p('999', 'D', 367_500.29),
    ]);
    expect(groups.map((g) => `${g.code}${g.direction}`)).toEqual(['999D', '34D', '21C']);
    expect(groups[1]).toMatchObject({ count: 2, newCount: 1 });
    expect(groups[1].total).toBeCloseTo(34_609.2, 2);
  });

  it('o mesmo código com sentidos opostos não se mistura (o 999 do BTG)', () => {
    const groups = groupProvisions([p('999', 'C', 5_500_000), p('999', 'D', 29.16)]);
    expect(groups).toHaveLength(2);
  });

  it('sem provisões, nada', () => {
    expect(groupProvisions([])).toEqual([]);
  });
});
