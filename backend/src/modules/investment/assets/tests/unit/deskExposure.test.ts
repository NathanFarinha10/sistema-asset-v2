import { describe, expect, it } from 'vitest';

import { exposureByDesk, NO_DESK } from '../../utils/deskExposure';

describe('exposição por mesa', () => {
  it('soma as posições próprias pela mesa da posição, maior primeiro', () => {
    const r = exposureByDesk([
      { deskSlug: 'credito', deskName: 'Crédito', marketValue: 30, exposure: 'propria' },
      { deskSlug: 'real-estate', deskName: 'Real estate', marketValue: 50, exposure: 'propria' },
      { deskSlug: 'credito', deskName: 'Crédito', marketValue: 20, exposure: 'propria' },
    ]);
    expect(r.map((d) => [d.slug, d.value, d.positions, d.pct])).toEqual([
      ['credito', 50, 2, 50],
      ['real-estate', 50, 1, 50],
    ]);
  });

  it('participação intra-fundo fica fora; posição sem mesa aparece como "Sem mesa"', () => {
    const r = exposureByDesk([
      {
        deskSlug: 'credito',
        deskName: 'Crédito',
        marketValue: 10,
        exposure: 'participacao_intra_fundo',
      },
      { deskSlug: null, deskName: null, marketValue: 5, exposure: 'propria' },
    ]);
    expect(r).toEqual([{ slug: NO_DESK, name: 'Sem mesa', value: 5, positions: 1, pct: 100 }]);
  });
});
