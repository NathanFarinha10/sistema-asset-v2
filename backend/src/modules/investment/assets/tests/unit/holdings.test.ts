import { describe, expect, it } from 'vitest';

import { summarizeHoldings, type Holding } from '../../utils/holdings';

const holding = (over: Partial<Holding>): Holding => ({
  instrumentId: 'recd11',
  fundId: 'dama',
  classId: 'dama-unica',
  positionId: 'p1',
  date: '2026-09-24',
  source: 'memoria_de_calculo',
  quantity: 100,
  unitPrice: 5.45,
  marketValue: 545,
  exposure: 'propria',
  ...over,
});

describe('quem detém cada ativo', () => {
  it('soma as posições próprias de fundos diferentes e diz de quando são', () => {
    const [summary] = summarizeHoldings([
      holding({}),
      holding({ fundId: 'outro', classId: 'outro-unica', date: '2026-08-25', marketValue: 455 }),
    ]);
    expect(summary).toMatchObject({
      marketValue: 1000,
      quantity: 200,
      funds: 2,
      classes: 2,
      oldestDate: '2026-08-25',
      newestDate: '2026-09-24',
      intraFund: false,
    });
  });

  it('participação intra-fundo aparece como detentora, mas fica fora do total', () => {
    const [summary] = summarizeHoldings([
      holding({ instrumentId: 'mz', fundId: 'fii-high', classId: 'subordinada', marketValue: 900 }),
      holding({
        instrumentId: 'mz',
        fundId: 'fii-high',
        classId: 'senior-v',
        marketValue: 100,
        exposure: 'participacao_intra_fundo',
      }),
    ]);
    expect(summary).toMatchObject({ marketValue: 900, funds: 1, classes: 2, intraFund: true });
  });

  it('posição sem quantidade deixa a quantidade total em aberto, não zero', () => {
    const [summary] = summarizeHoldings([holding({}), holding({ classId: 'c2', quantity: null })]);
    expect(summary.quantity).toBeNull();
    expect(summary.marketValue).toBe(1090);
  });
});
