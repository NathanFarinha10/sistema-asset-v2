import { describe, expect, it } from 'vitest';

import {
  assetClassesOfLines,
  plIdentity,
  plVariationPct,
  provisionAmount,
} from '../../utils/dayPortfolio';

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

describe('variação do PL contra a carteira anterior', () => {
  it('é o PL de hoje sobre o anterior, em %', () => {
    expect(plVariationPct(110, 100)).toBeCloseTo(10);
    expect(plVariationPct(90, 100)).toBeCloseTo(-10);
  });

  it('sem carteira anterior ou com PL anterior zero, não há variação', () => {
    expect(plVariationPct(100, null)).toBeNull();
    expect(plVariationPct(100, 0)).toBeNull();
  });
});

describe('classe de ativo das linhas da carteira', () => {
  const inputs = {
    categoryDefault: new Map([['cri', 'sub-credito']]),
    assetClassException: new Map([['b', 'acoes']]),
    parentOf: new Map<string, string | null>([
      ['sub-credito', 'credito'],
      ['credito', null],
      ['acoes', null],
    ]),
    nodeName: new Map([
      ['sub-credito', 'CRI'],
      ['credito', 'Crédito privado'],
      ['acoes', 'Ações'],
    ]),
  };
  const categories = new Map<string, string | null>([
    ['a', 'cri'],
    ['b', 'cri'],
    ['c', 'outra'],
  ]);
  const result = assetClassesOfLines(
    [{ instrumentId: 'a' }, { instrumentId: 'b' }, { instrumentId: 'c' }, { instrumentId: null }],
    categories,
    inputs,
  );

  it('usa o padrão da categoria, subindo até a classe de topo', () => {
    expect(result.get('a')).toEqual({ id: 'credito', name: 'Crédito privado' });
  });

  it('a exceção do ativo vence o padrão', () => {
    expect(result.get('b')).toEqual({ id: 'acoes', name: 'Ações' });
  });

  it('ativo sem classe resolvida fica como "Sem classe"; linha sem instrumento não entra', () => {
    expect(result.get('c')).toEqual({ id: 'sem_classe', name: 'Sem classe' });
    expect(result.size).toBe(3);
  });
});

describe('valor da PDD da linha', () => {
  it('valor de mercado × % de provisão', () => {
    expect(provisionAmount(200_000, 2.5)).toBeCloseTo(5000, 8);
  });

  it('sem % ou com zero a linha não tem PDD', () => {
    expect(provisionAmount(200_000, null)).toBeNull();
    expect(provisionAmount(200_000, 0)).toBeNull();
  });
});
