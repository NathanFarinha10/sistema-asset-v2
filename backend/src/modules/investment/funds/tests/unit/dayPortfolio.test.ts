import { describe, expect, it } from 'vitest';

import {
  assetClassesOfLines,
  groupProvisions,
  markNewProvisions,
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
