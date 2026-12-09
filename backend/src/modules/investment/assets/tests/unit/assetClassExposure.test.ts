import { describe, expect, it } from 'vitest';

import { exposureByAssetClass, NO_ASSET_CLASS } from '../../utils/assetClassExposure';

describe('exposição por classe de ativo', () => {
  it('soma as posições próprias pela classe de ativo do ativo, maior primeiro', () => {
    const r = exposureByAssetClass([
      { assetClassId: 'credito', assetClassName: 'Crédito', marketValue: 30, exposure: 'propria' },
      {
        assetClassId: 'ativos-reais',
        assetClassName: 'Ativos reais',
        marketValue: 50,
        exposure: 'propria',
      },
      { assetClassId: 'credito', assetClassName: 'Crédito', marketValue: 20, exposure: 'propria' },
    ]);
    expect(r.map((d) => [d.id, d.value, d.positions, d.pct])).toEqual([
      ['credito', 50, 2, 50],
      ['ativos-reais', 50, 1, 50],
    ]);
  });

  it('participação intra-fundo fica fora; posição sem classe aparece como "Sem classe"', () => {
    const r = exposureByAssetClass([
      {
        assetClassId: 'credito',
        assetClassName: 'Crédito',
        marketValue: 10,
        exposure: 'participacao_intra_fundo',
      },
      { assetClassId: null, assetClassName: null, marketValue: 5, exposure: 'propria' },
    ]);
    expect(r).toEqual([
      { id: NO_ASSET_CLASS, name: 'Sem classe', value: 5, positions: 1, pct: 100 },
    ]);
  });
});
