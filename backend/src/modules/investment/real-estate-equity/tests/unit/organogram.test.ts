import { describe, expect, it } from 'vitest';

import type { Holder, OwnershipMap } from '@shared/domain/ownership';

import { buildOrganogram } from '../../utils/organogram';

const inst = (instrumentId: string, pct: number | null): Holder => ({
  instrumentId,
  name: null,
  pct,
});
const named = (name: string, pct: number | null): Holder => ({ instrumentId: null, name, pct });
const names = new Map([
  ['hdi', 'HIGH DESENVOLVIMENTO IMOBILIÁRIO LTDA'],
  ['tgh', 'TGH'],
  ['palme', 'Palme'],
  ['bgreat', 'BGreat'],
  ['duo', 'Duo'],
  ['santua', 'Santuá'],
]);

// A cadeia real do pacote: a HDI detém as holdings sem percentual (não consta nos dados), e as
// holdings detêm o empreendimento pelo quadro direto da SPE.
const ownership: OwnershipMap = new Map<string, readonly Holder[]>([
  ['tgh', [inst('hdi', null)]],
  ['palme', [inst('hdi', null)]],
  ['bgreat', [inst('tgh', 50)]],
  ['duo', [named('SOMOS', 10), named('PARTINI', 10), inst('tgh', 50)]],
  ['santua', [inst('palme', 2), named('PALME BOOK 01', 98)]],
]);
const projects = new Set(['bgreat', 'duo', 'santua']);

describe('organograma desenhado do cadastro', () => {
  const { roots, stepsWithoutPct } = buildOrganogram(ownership, names, projects);

  it('a raiz é quem detém e não é detido (a HDI), e a árvore desce até os empreendimentos', () => {
    expect(roots).toHaveLength(1);
    expect(roots[0]).toMatchObject({
      name: 'HIGH DESENVOLVIMENTO IMOBILIÁRIO LTDA',
      effectivePct: 100,
    });
    expect(roots[0].children.map((c) => c.name)).toEqual(['Palme', 'TGH']);
    expect(roots[0].children[1].children.map((c) => c.name)).toEqual(['BGreat', 'Duo']);
  });

  it('percentual ausente na holding deixa o efetivo vazio dali para baixo (nunca zero)', () => {
    const tgh = roots[0].children.find((c) => c.name === 'TGH');
    expect(tgh).toMatchObject({ pct: null, effectivePct: null });
    expect(tgh?.children[0]).toMatchObject({ name: 'BGreat', pct: 50, effectivePct: null });
    expect(stepsWithoutPct).toBe(2); // as duas holdings
  });

  it('o empreendimento com dados liga à página dele; a holding, não', () => {
    const tgh = roots[0].children.find((c) => c.name === 'TGH');
    expect(tgh?.projectId).toBeNull();
    expect(tgh?.children.find((c) => c.name === 'Duo')?.projectId).toBe('duo');
  });

  it('os outros sócios do instrumento aparecem, com o que falta para 100%', () => {
    const duo = roots[0].children
      .find((c) => c.name === 'TGH')
      ?.children.find((c) => c.name === 'Duo');
    expect(duo?.partners).toEqual([
      { instrumentId: null, name: 'SOMOS', pct: 10 },
      { instrumentId: null, name: 'PARTINI', pct: 10 },
    ]);
    expect(duo?.remainderPct).toBe(30); // 50 + 10 + 10 = 70
    const bgreat = roots[0].children
      .find((c) => c.name === 'TGH')
      ?.children.find((c) => c.name === 'BGreat');
    expect(bgreat?.remainderPct).toBe(50);
  });

  it('o quadro com sócio sem percentual não diz o que falta', () => {
    const own: OwnershipMap = new Map([['x', [named('A', null), named('B', 40)]]]);
    const result = buildOrganogram(
      new Map([...own, ['x', [inst('r', null), named('B', 40)]]]),
      new Map([
        ['x', 'X'],
        ['r', 'R'],
      ]),
      new Set(),
    );
    expect(result.roots[0].children[0].remainderPct).toBeNull();
  });

  it('sem quadro nenhum, não há raiz e a tela mostra o vazio', () => {
    expect(buildOrganogram(new Map(), names, projects)).toEqual({ roots: [], stepsWithoutPct: 0 });
  });

  it('não trava em ciclo que já estava gravado', () => {
    const cycle: OwnershipMap = new Map([
      ['a', [inst('b', 50)]],
      ['b', [inst('a', 50)]],
    ]);
    expect(() =>
      buildOrganogram(
        cycle,
        new Map([
          ['a', 'A'],
          ['b', 'B'],
        ]),
        new Set(),
      ),
    ).not.toThrow();
  });
});
