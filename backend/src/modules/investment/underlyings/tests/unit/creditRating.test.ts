import { describe, expect, it } from 'vitest';

import { DEFAULT_METHODOLOGY as M, type CreditMethodology } from '../../utils/creditMethodology';
import {
  assessCredit,
  bandOf,
  compose,
  evaluateCeilings,
  indicativeRate,
  interp,
  ltvOf,
  scoreDays,
  scoreDscr,
  scoreLtv,
} from '../../utils/creditRating';
import { exposure } from '../support/exposure';

/** Portado de `tests/cci-rating.test.ts` do sistema anterior (pacote gestao-de-ccis). */
const close = (value: number | null, expected: number, tolerance = 1e-6) =>
  expect(Math.abs((value as number) - expected)).toBeLessThanOrEqual(tolerance);

describe('metodologia extraída do painel de origem', () => {
  it('os pesos dos pilares somam 1, e os critérios de cada pilar também', () => {
    close(
      M.pillars.reduce((sum, p) => sum + p.weight, 0),
      1,
      1e-9,
    );
    for (const pillar of M.pillars) {
      close(
        pillar.criteria.reduce((sum, c) => sum + c.weight, 0),
        1,
        1e-9,
      );
    }
  });

  it('os pesos são exatamente os do original', () => {
    // Trava os quatro números que governam todo o rating da carteira.
    expect(Object.fromEntries(M.pillars.map((p) => [p.id, p.weight]))).toEqual({
      colateral: 0.3,
      fluxo: 0.25,
      credito: 0.3,
      estrutura: 0.15,
    });
  });

  it('as 20 bandas vão de AAA a D, em ordem decrescente de corte', () => {
    expect(M.bands).toHaveLength(20);
    expect(M.bands[0].rating).toBe('AAA');
    expect(M.bands[M.bands.length - 1].rating).toBe('D');
    for (let i = 1; i < M.bands.length; i++)
      expect(M.bands[i].min).toBeLessThan(M.bands[i - 1].min);
  });

  it('BBB- é o piso do grau de investimento', () => {
    const floor = M.bands.find((b) => b.rating === 'BBB-');
    expect(floor?.grade).toBe('Grau de investimento');
    expect(M.bands.find((b) => b.rating === 'BB+')?.grade).toBe('Grau especulativo');
    expect(floor?.min).toBe(58);
  });

  it('todo rating tem spread, e o spread cresce conforme o risco; D não tem taxa', () => {
    const ratings = M.bands.map((b) => b.rating);
    for (const rating of ratings) expect(rating in M.spreads).toBe(true);
    expect(M.spreads['D']).toBeNull();
    const priced = ratings.filter((r) => M.spreads[r] !== null);
    for (let i = 1; i < priced.length; i++) {
      expect(M.spreads[priced[i]] as number).toBeGreaterThan(M.spreads[priced[i - 1]] as number);
    }
  });

  it('as curvas e os tetos que estavam no código agora são parâmetro da metodologia', () => {
    expect(M.curves.ltv[0]).toEqual([0, 100]);
    expect(M.curves.ltv[M.curves.ltv.length - 1]).toEqual([130, 0]);
    expect(M.ceilings.map((c) => c.rating)).toEqual(['D', 'CC', 'CCC', 'CC', 'BB+', 'B+', 'BB+']);
    expect(M.eligibility).toEqual({ maxDaysPastDue: 90, maxLtv: 100 });
    expect(M.minimumCoverage).toBe(0.8);
  });
});

describe('curvas de nota', () => {
  it('interpola entre âncoras e achata fora das pontas', () => {
    close(
      interp(45, [
        [40, 92],
        [50, 86],
      ]),
      89,
    );
    close(
      interp(-10, [
        [0, 100],
        [40, 92],
      ]),
      100,
    );
    close(
      interp(999, [
        [0, 100],
        [40, 92],
      ]),
      92,
    );
  });

  it('LTV nas âncoras do original', () => {
    close(scoreLtv(0, M), 100);
    close(scoreLtv(70, M), 60);
    close(scoreLtv(100, M), 14);
    close(scoreLtv(130, M), 0);
    close(scoreLtv(200, M), 0, 0);
  });

  it('DSCR nas âncoras do original', () => {
    close(scoreDscr(0.7, M), 0);
    close(scoreDscr(1.0, M), 25);
    close(scoreDscr(1.25, M), 72);
    close(scoreDscr(2.0, M), 100);
  });

  it('atraso nas âncoras do original', () => {
    close(scoreDays(0, M), 100);
    close(scoreDays(30, M), 45);
    close(scoreDays(90, M), 8);
    close(scoreDays(180, M), 0);
    close(scoreDays(600, M), 0, 0);
  });

  it('sem dado não vira zero', () => {
    // Zero é a pior nota possível; ausência de dado é outra coisa.
    expect(scoreLtv(null, M)).toBeNull();
    expect(scoreDscr(null, M)).toBeNull();
    expect(scoreDays(null, M)).toBeNull();
  });

  it('a curva é da metodologia: trocar a âncora muda a nota', () => {
    const stricter: CreditMethodology = {
      ...M,
      curves: {
        ...M.curves,
        ltv: [
          [0, 100],
          [50, 0],
        ],
      },
    };
    close(scoreLtv(25, stricter), 50);
  });
});

describe('LTV', () => {
  it('saldo sobre garantia, em porcento', () => {
    close(ltvOf({ balance: 700, collateralValue: 1000, retainedCollateral: null }), 70);
  });

  it('sem garantia não há LTV', () => {
    expect(ltvOf({ balance: 700, collateralValue: null, retainedCollateral: null })).toBeNull();
    expect(ltvOf({ balance: 700, collateralValue: 0, retainedCollateral: null })).toBeNull();
    expect(ltvOf({ balance: null, collateralValue: 1000, retainedCollateral: null })).toBeNull();
  });

  it('é uma definição só: o colateral retido entra na garantia', () => {
    close(ltvOf({ balance: 700, collateralValue: 1000, retainedCollateral: 400 }), 50);
  });
});

describe('nota composta', () => {
  it('critério sem nota sai da conta em vez de valer zero', () => {
    // Só o LTV preenchido: a nota é a do LTV, não diluída pelos vazios.
    const result = compose(exposure({ id: 'a', balance: 700, collateralValue: 1000 }), M);
    close(result.score, 60, 1e-9);
    expect(result.coverage).toBeLessThan(1);
  });

  it('cobertura mede quanto do peso foi avaliado', () => {
    // Só o pilar de colateral teve nota: 30% do peso total.
    close(
      compose(exposure({ id: 'a', balance: 700, collateralValue: 1000 }), M).coverage,
      0.3,
      1e-9,
    );
  });

  it('sem nenhuma nota, o score é nulo', () => {
    const result = compose(exposure({ id: 'vazia' }), M);
    expect(result.score).toBeNull();
    close(result.coverage, 0);
  });

  it('banda pela nota', () => {
    expect(bandOf(95, M).rating).toBe('AAA');
    expect(bandOf(58, M).rating).toBe('BBB-');
    expect(bandOf(57.9, M).rating).toBe('BB+');
    expect(bandOf(0, M).rating).toBe('D');
  });
});

describe('tetos', () => {
  it('atraso de 90 dias limita a CCC; 180, a CC', () => {
    expect(evaluateCeilings(exposure({ id: 'a', daysPastDue: 90 }), M).ceiling).toBe('CCC');
    expect(evaluateCeilings(exposure({ id: 'b', daysPastDue: 180 }), M).ceiling).toBe('CC');
  });

  it('LTV acima de 100% limita a BB+', () => {
    const result = evaluateCeilings(exposure({ id: 'a', balance: 1100, collateralValue: 1000 }), M);
    expect(result.ceiling).toBe('BB+');
  });

  it('DSCR abaixo de 0,9x limita a B+, e abaixo de 1,0x, a BB+ (uma regra por grupo)', () => {
    expect(evaluateCeilings(exposure({ id: 'a', dscr: 0.8 }), M).ceiling).toBe('B+');
    const slightly = evaluateCeilings(exposure({ id: 'b', dscr: 0.95 }), M);
    expect(slightly.ceiling).toBe('BB+');
    expect(slightly.reasons).toHaveLength(1);
  });

  it('default declarado força D, e não é apenas teto', () => {
    const result = evaluateCeilings(
      exposure({ id: 'a', declaredDefault: true, daysPastDue: 0 }),
      M,
    );
    expect(result.forced).toBe('D');
    expect(result.ceiling).toBeNull();
  });

  it('entre vários tetos vale o mais severo, e os dois motivos ficam registrados', () => {
    const result = evaluateCeilings(
      exposure({ id: 'a', daysPastDue: 200, balance: 1100, collateralValue: 1000 }),
      M,
    );
    // Atraso ≥ 180 é mais severo que LTV > 100. Do grupo do atraso vale só a primeira regra.
    expect(result.ceiling).toBe('CC');
    expect(result.reasons).toHaveLength(2);
  });

  it('recuperação judicial limita a CC', () => {
    expect(evaluateCeilings(exposure({ id: 'a', inRecovery: true }), M).ceiling).toBe('CC');
  });

  it('o teto é teto: colateral perfeito não compra rating com 120 dias de atraso', () => {
    const result = assessCredit(
      exposure({
        id: 'a',
        daysPastDue: 120,
        balance: 100,
        collateralValue: 1000,
        qualitative: { garantia_tipo: { score: 100 }, colateral_qual: { score: 100 } },
      }),
      M,
    );
    const collateral = result.pillars.find((p) => p.id === 'colateral');
    // LTV de 10% dá 98 na curva (não 100: ela só chega a 100 com LTV zero).
    expect(collateral?.score as number).toBeGreaterThan(98);
    expect(result.rating).toBe('CCC');
  });
});

describe('rating final', () => {
  it('sem teto, o rating é o da banda', () => {
    const result = assessCredit(
      exposure({ id: 'a', balance: 300, collateralValue: 1000, daysPastDue: 0 }),
      M,
    );
    expect(result.rating).toBe(result.band?.rating);
  });

  it('o rating do comitê prevalece sem apagar o calculado', () => {
    const result = assessCredit(
      exposure({ id: 'a', balance: 300, collateralValue: 1000, manualRating: 'B' }),
      M,
    );
    expect(result.manual).toBe('B');
    expect(result.published).toBe('B');
    expect(result.rating).not.toBeNull();
    expect(result.rating).not.toBe('B');
    expect(result.spreadBps).toBe(M.spreads['B']);
  });

  it('CCI sem nenhum dado não recebe rating inventado', () => {
    const result = assessCredit(exposure({ id: 'vazia' }), M);
    expect(result.score).toBeNull();
    expect(result.rating).toBeNull();
    expect(result.published).toBeNull();
  });

  it('o teto limita por cima, nunca melhora um rating pior', () => {
    // 600 dias zeram a nota de inadimplência, e a composta cai para D. O teto de atraso é CC, melhor
    // que D, então não se aplica: usá-lo promoveria um crédito quebrado.
    const result = assessCredit(exposure({ id: 'a', daysPastDue: 600 }), M);
    expect(result.band?.rating).toBe('D');
    expect(result.rating).toBe('D');
    expect(result.ceilings.some((c) => c.rating === 'CC')).toBe(true);
  });

  it('com colateral bom, o teto de atraso morde', () => {
    const result = assessCredit(
      exposure({ id: 'a', daysPastDue: 200, balance: 200, collateralValue: 1000 }),
      M,
    );
    expect(result.band?.rating).not.toBe('CC');
    expect(result.rating).toBe('CC');
  });

  it('rating D por nota baixa não é default declarado', () => {
    // 600 dias e LTV de 138% zeram a nota: cai na banda D sem ninguém ter declarado default. O
    // resultado diz qual é o caso, para a tela não rotular de "inadimplente" o que é só nota baixa.
    const low = assessCredit(
      exposure({ id: 'a', daysPastDue: 2232, balance: 1388, collateralValue: 1000 }),
      M,
    );
    expect(low.rating).toBe('D');
    expect(low.declaredDefault).toBe(false);
    expect(assessCredit(exposure({ id: 'b', declaredDefault: true }), M).declaredDefault).toBe(
      true,
    );
  });
});

describe('rating preliminar (decisão de 24/11/2026)', () => {
  const sixty = exposure({ id: 'a', balance: 300, collateralValue: 1000, daysPastDue: 0 });
  const full = exposure({
    id: 'b',
    balance: 300,
    collateralValue: 1000,
    daysPastDue: 0,
    dscr: 1.6,
    qualitative: Object.fromEntries(
      M.pillars.flatMap((p) =>
        p.criteria.filter((c) => c.type === 'qualitative').map((c) => [c.id, { score: 80 }]),
      ),
    ),
  });

  it('com cobertura abaixo do mínimo da metodologia, o rating aparece marcado como preliminar', () => {
    const result = assessCredit(sixty, M);
    close(result.coverage, 0.6, 1e-9);
    expect(result.rating).not.toBeNull();
    expect(result.preliminary).toBe(true);
  });

  it('com cobertura total, deixa de ser preliminar', () => {
    const result = assessCredit(full, M);
    close(result.coverage, 1, 1e-9);
    expect(result.preliminary).toBe(false);
  });

  it('o mínimo é da metodologia: baixá-lo numa versão nova tira a marca', () => {
    const relaxed: CreditMethodology = { ...M, minimumCoverage: 0.5 };
    expect(assessCredit(sixty, relaxed).preliminary).toBe(false);
  });

  it('o rating do comitê decide e não é preliminar', () => {
    expect(assessCredit({ ...sixty, manualRating: 'A' }, M).preliminary).toBe(false);
  });

  it('sem rating não há o que marcar', () => {
    expect(assessCredit(exposure({ id: 'vazia' }), M).preliminary).toBe(false);
  });
});

describe('taxa indicativa', () => {
  it('NTN-B mais o spread, em pontos percentuais', () => {
    close(indicativeRate(370, 7.2), 10.9, 1e-9);
  });

  it('sem spread ou sem NTN-B não há taxa', () => {
    expect(indicativeRate(null, 7.2)).toBeNull();
    expect(indicativeRate(370, null)).toBeNull();
  });
});
