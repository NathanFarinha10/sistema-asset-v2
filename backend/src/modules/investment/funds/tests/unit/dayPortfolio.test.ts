import { describe, expect, it } from 'vitest';

import { markNewProvisions, plIdentity } from '../../utils/dayPortfolio';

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
