import { describe, expect, it } from 'vitest';

import {
  checkHolders,
  effectiveStake,
  holdingsTree,
  ownersOf,
  summarize,
  type Holder,
  type OwnershipMap,
} from '../../utils/ownership';

const inst = (instrumentId: string, pct: number | null): Holder => ({
  instrumentId,
  name: null,
  pct,
});
const named = (name: string, pct: number | null): Holder => ({ instrumentId: null, name, pct });
const map = (entries: Record<string, Holder[]>): OwnershipMap => new Map(Object.entries(entries));

describe('checkHolders', () => {
  it('aceita o quadro direto de um empreendimento do pacote (Duo: cinco sócios, 100%)', () => {
    // Pacote real-estate-equity, estrutura.csv: SOMOS 10 · PARTINI 10 · PORTO BELO 10 · NOVA 20 · TGH 50.
    const result = checkHolders(
      'duo',
      [
        named('SOMOS', 10),
        named('PARTINI', 10),
        named('PORTO BELO', 10),
        named('NOVA', 20),
        inst('tgh', 50),
      ],
      map({}),
    );
    expect(result).toMatchObject({ ok: true, sum: 100 });
  });

  it('aceita soma abaixo de 100 (BGreat: só a TGH, 50%) e percentual com quatro casas', () => {
    expect(checkHolders('bgreat', [inst('tgh', 50)], map({}))).toMatchObject({ ok: true, sum: 50 });
    const fine = checkHolders('x', [named('A', 0.0798)], map({}));
    expect(fine).toMatchObject({ ok: true, sum: 0.0798 });
  });

  it('recusa o quadro que a fonte entregou errado (Life: 0,3% + 99,8% = 100,1%)', () => {
    // Caso real do pacote: a planilha soma 100,1%. Não entra em silêncio: vira pendência.
    const result = checkHolders(
      'life',
      [named('IN INTELIG CONSTRUTIVA', 0.3), inst('tgh', 99.8)],
      map({}),
    );
    expect(result).toMatchObject({ ok: false, code: 'SOMA_ACIMA_DE_100' });
  });

  it('recusa soma acima de 100%', () => {
    const result = checkHolders('x', [named('A', 60), named('B', 50)], map({}));
    expect(result).toMatchObject({ ok: false, code: 'SOMA_ACIMA_DE_100' });
  });

  it('tolera o arredondamento da fonte na soma', () => {
    const result = checkHolders(
      'x',
      [named('A', 33.3333), named('B', 33.3333), named('C', 33.3334)],
      map({}),
    );
    expect(result.ok).toBe(true);
  });

  it('recusa percentual zero, negativo ou acima de 100', () => {
    for (const pct of [0, -5, 100.5]) {
      expect(checkHolders('x', [named('A', pct)], map({}))).toMatchObject({
        ok: false,
        code: 'PERCENTUAL_INVALIDO',
      });
    }
  });

  it('aceita sócio sem percentual (não vira zero)', () => {
    const result = checkHolders('x', [named('A', null), named('B', 40)], map({}));
    expect(result).toMatchObject({ ok: true, sum: 40 });
    if (result.ok) expect(result.holders[0].pct).toBeNull();
  });

  it('recusa sócio sem identidade, com as duas identidades e sócio de si mesmo', () => {
    expect(checkHolders('x', [{ instrumentId: null, name: '  ', pct: 10 }], map({}))).toMatchObject(
      {
        code: 'SOCIO_SEM_IDENTIDADE',
      },
    );
    expect(checkHolders('x', [{ instrumentId: 'a', name: 'A', pct: 10 }], map({}))).toMatchObject({
      code: 'SOCIO_AMBIGUO',
    });
    expect(checkHolders('x', [inst('x', 10)], map({}))).toMatchObject({
      code: 'SOCIO_DE_SI_MESMO',
    });
  });

  it('recusa sócio repetido, inclusive o nome com outra grafia', () => {
    expect(checkHolders('x', [inst('a', 10), inst('a', 20)], map({}))).toMatchObject({
      code: 'SOCIO_REPETIDO',
    });
    expect(
      checkHolders('x', [named('Emoções', 10), named(' EMOCOES  ', 20)], map({})),
    ).toMatchObject({
      code: 'SOCIO_REPETIDO',
    });
  });

  it('recusa o ciclo: o sócio já é detido por este instrumento', () => {
    // hdi é detido por spe; então spe não pode ter hdi como sócio de novo… e hdi não pode ter spe.
    const ownership = map({ hdi: [inst('spe', 100)] });
    expect(checkHolders('spe', [inst('hdi', 50)], ownership)).toMatchObject({
      ok: false,
      code: 'CICLO_NA_PARTICIPACAO',
    });
  });

  it('recusa o ciclo indireto (por dois níveis)', () => {
    const ownership = map({ b: [inst('a', 100)], c: [inst('b', 100)] });
    // a detém b, b detém c; c não pode deter a.
    expect(checkHolders('a', [inst('c', 10)], ownership)).toMatchObject({
      code: 'CICLO_NA_PARTICIPACAO',
    });
  });
});

describe('summarize', () => {
  it('diz o que falta para 100% quando todos têm percentual', () => {
    expect(summarize([named('A', 60), named('B', 30)])).toEqual({
      sum: 90,
      withoutPct: 0,
      remainder: 10,
    });
  });

  it('não diz o que falta quando algum sócio está sem percentual', () => {
    expect(summarize([named('A', 60), named('B', null)])).toEqual({
      sum: 60,
      withoutPct: 1,
      remainder: null,
    });
  });

  it('quadro vazio não tem resto', () => {
    expect(summarize([]).remainder).toBeNull();
  });
});

describe('ownersOf', () => {
  it('sobe pelos donos dos donos, sem travar no ciclo', () => {
    const ownership = map({
      spe: [inst('holding', 50)],
      holding: [inst('hdi', 40)],
      hdi: [inst('spe', 1)],
    });
    expect([...ownersOf(ownership, 'spe')].sort()).toEqual(['hdi', 'holding', 'spe']);
  });
});

describe('effectiveStake', () => {
  it('multiplica os percentuais ao longo do caminho', () => {
    const ownership = map({ spe: [inst('holding', 50)], holding: [inst('hdi', 40)] });
    expect(effectiveStake(ownership, 'hdi', 'spe')).toEqual({
      pct: 20,
      paths: 1,
      incompletePaths: 0,
    });
  });

  it('soma os caminhos: 50% de duas holdings que têm 40% da mesma SPE valem 40%', () => {
    const ownership = map({
      spe: [inst('h1', 40), inst('h2', 40)],
      h1: [inst('hdi', 50)],
      h2: [inst('hdi', 50)],
    });
    expect(effectiveStake(ownership, 'hdi', 'spe')).toEqual({
      pct: 40,
      paths: 2,
      incompletePaths: 0,
    });
  });

  it('caminho sem percentual não vira zero em silêncio: é contado à parte', () => {
    // HDI na TGH não existe nos dados do sistema anterior.
    const ownership = map({ spe: [inst('tgh', 50)], tgh: [inst('hdi', null)] });
    expect(effectiveStake(ownership, 'hdi', 'spe')).toEqual({
      pct: 0,
      paths: 0,
      incompletePaths: 1,
    });
  });

  it('sócio direto de 100% (Alto da Gloria: HDI 100% da SPE)', () => {
    expect(effectiveStake(map({ spe: [inst('hdi', 100)] }), 'hdi', 'spe').pct).toBe(100);
  });

  it('um instrumento detém 100% de si mesmo; quem não alcança tem zero', () => {
    expect(effectiveStake(map({}), 'a', 'a').pct).toBe(100);
    expect(effectiveStake(map({ spe: [inst('x', 10)] }), 'hdi', 'spe')).toEqual({
      pct: 0,
      paths: 0,
      incompletePaths: 0,
    });
  });

  it('não trava em ciclo que já estava gravado', () => {
    const ownership = map({ a: [inst('b', 50)], b: [inst('a', 50)] });
    expect(effectiveStake(ownership, 'a', 'b').pct).toBe(50);
  });
});

describe('holdingsTree', () => {
  it('desce da raiz com o percentual direto e o efetivo de cada nível', () => {
    const ownership = map({
      tgh: [inst('hdi', 80)],
      bgreat: [inst('tgh', 50)],
      duo: [inst('tgh', 50), named('SOMOS', 10)],
    });
    const tree = holdingsTree(ownership, 'hdi');
    expect(tree).toHaveLength(1);
    expect(tree[0]).toMatchObject({ instrumentId: 'tgh', pct: 80, effectivePct: 80 });
    expect(tree[0].children.map((c) => [c.instrumentId, c.pct, c.effectivePct]).sort()).toEqual([
      ['bgreat', 50, 40],
      ['duo', 50, 40],
    ]);
  });

  it('o degrau sem percentual deixa o efetivo vazio dali para baixo', () => {
    const ownership = map({ tgh: [inst('hdi', null)], bgreat: [inst('tgh', 50)] });
    const tree = holdingsTree(ownership, 'hdi');
    expect(tree[0]).toMatchObject({ pct: null, effectivePct: null });
    expect(tree[0].children[0]).toMatchObject({ pct: 50, effectivePct: null });
  });

  it('não trava em ciclo', () => {
    const ownership = map({ b: [inst('a', 50)], a: [inst('b', 50)] });
    expect(() => holdingsTree(ownership, 'a')).not.toThrow();
  });
});
