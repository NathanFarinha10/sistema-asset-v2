import { describe, expect, it } from 'vitest';

import { DEFAULT_PDD_SCALE as SCALE } from '../../utils/creditMethodology';
import {
  byCategory,
  concentration,
  creditKpis,
  dataBaseOf,
  debtorGroups,
  inScope,
  NOT_INFORMED,
  scenarioOfBand,
  simulateProvision,
  totalCollateralOf,
} from '../../utils/creditIndicators';
import { config as cfg, exposure } from '../support/exposure';

/** Portado de `tests/cci-indicadores.test.ts` do sistema anterior (sem as séries, que não vêm). */
const close = (value: number | null, expected: number, tolerance = 1e-6) =>
  expect(Math.abs((value as number) - expected)).toBeLessThanOrEqual(tolerance);

describe('indicadores da carteira', () => {
  const list = [
    exposure({
      id: '1',
      balance: 1_000_000,
      collateralValue: 2_000_000,
      daysPastDue: 0,
      rate: 10,
      duration: 2,
    }),
    exposure({
      id: '2',
      balance: 1_000_000,
      collateralValue: 1_000_000,
      daysPastDue: 100,
      rate: 20,
      duration: 4,
      overdueAmount: 50_000,
    }),
  ];

  it('saldo e garantia somam a carteira', () => {
    const kpis = creditKpis(list, list, cfg);
    close(kpis.balance, 2_000_000);
    close(kpis.collateral, 3_000_000);
    close(kpis.ltv, (2 / 3) * 100);
    expect(kpis.count).toBe(2);
  });

  it('atraso e inadimplência medem coisas diferentes', () => {
    const kpis = creditKpis(list, list, cfg);
    // O contrato 2 inteiro tem atraso: 50% do saldo.
    close(kpis.pctPastDue, 50);
    close(kpis.pctOver90, 50);
    // Mas só R$ 50 mil estão de fato vencidos: 2,5% do saldo.
    close(kpis.pctOverdue, 2.5);
    expect(kpis.overdueCount).toBe(1);
    close(kpis.overdueAmount, 50_000);
  });

  it('duration e taxa são médias PONDERADAS pelo saldo', () => {
    const unequal = [
      exposure({ id: 'a', balance: 3_000_000, rate: 10, duration: 1 }),
      exposure({ id: 'b', balance: 1_000_000, rate: 20, duration: 5 }),
    ];
    const kpis = creditKpis(unequal, unequal, cfg);
    // A média simples daria 15% e 3 anos; a ponderada dá 12,5% e 2.
    close(kpis.rateAvg, 12.5);
    close(kpis.durationAvg, 2);
  });

  it('ativo sem taxa não entra na média em vez de entrar como zero', () => {
    const l = [
      exposure({ id: 'a', balance: 1_000_000, rate: 10 }),
      exposure({ id: 'b', balance: 1_000_000, rate: null }),
    ];
    close(creditKpis(l, l, cfg).rateAvg, 10);
  });

  it('carteira vazia não divide por zero', () => {
    const kpis = creditKpis([], [], cfg);
    close(kpis.balance, 0);
    expect(kpis.ltv).toBeNull();
    expect(kpis.pctPastDue).toBeNull();
    close(kpis.provisionPct, 0);
  });

  it('a garantia soma o colateral retido', () => {
    // Ignorá-lo faria o LTV da carteira parecer pior do que é.
    close(
      totalCollateralOf({ collateralValue: 1_000_000, retainedCollateral: 200_000 }),
      1_200_000,
    );
    close(totalCollateralOf({ collateralValue: 1_000_000, retainedCollateral: null }), 1_000_000);
  });

  it('o LTV da carteira inclui o saldo de quem não tem garantia; o "coberto" não', () => {
    const l = [
      exposure({ id: 'a', balance: 700, collateralValue: 1000 }),
      exposure({ id: 'b', balance: 300, collateralValue: null }),
    ];
    const kpis = creditKpis(l, l, cfg);
    close(kpis.ltv, 100);
    close(kpis.ltvCovered, 70);
  });
});

describe('distribuição por categoria', () => {
  const list = [
    exposure({ id: '1', balance: 700, indexer: 'IPCA' }),
    exposure({ id: '2', balance: 200, indexer: 'CDI' }),
    exposure({ id: '3', balance: 100, indexer: null }),
  ];

  it('soma saldo por categoria e calcula o percentual', () => {
    const slices = byCategory(list, (e) => e.indexer);
    expect(slices[0].label).toBe('IPCA');
    close(slices[0].amount, 700);
    close(slices[0].pct, 70);
  });

  it('"Não informado" vai para o fim, mesmo sendo grande', () => {
    // Ordenado por valor ele encabeçaria a legenda como se fosse a principal categoria da carteira,
    // quando é justamente a ausência de classificação.
    const big = [
      exposure({ id: '1', balance: 100, indexer: 'IPCA' }),
      exposure({ id: '2', balance: 900, indexer: null }),
    ];
    const slices = byCategory(big, (e) => e.indexer);
    expect(slices[slices.length - 1].label).toBe(NOT_INFORMED);
    close(slices[slices.length - 1].amount, 900);
  });
});

describe('simulador de PDD', () => {
  const list = [
    exposure({ id: '1', debtor: 'MENDES', vehicle: 'F', daysPastDue: 0, balance: 300_000 }),
    exposure({ id: '2', debtor: 'MENDES', vehicle: 'F', daysPastDue: 21, balance: 200_000 }),
    exposure({ id: '3', debtor: 'OUTRO', vehicle: 'F', daysPastDue: 0, balance: 500_000 }),
  ];

  it('agrupa por devedor e usa o pior atraso do grupo', () => {
    const mendes = debtorGroups(list, cfg).find((g) => g.debtor === 'MENDES');
    expect(mendes?.count).toBe(2);
    close(mendes?.balance ?? null, 500_000);
    expect(mendes?.days).toBe(21); // o pior do grupo, não o de cada CCI
  });

  it('os grupos saem do maior saldo para o menor', () => {
    expect(debtorGroups(list, cfg).map((g) => g.balance)).toEqual([500_000, 500_000]);
  });

  it('sem cenário aplicado, a simulação é igual à provisão atual', () => {
    const result = simulateProvision(list, cfg, {});
    close(result.delta, 0);
    expect(result.simulatedCount).toBe(0);
    close(result.simulatedProvision, result.currentProvision);
  });

  it('mover um devedor de faixa muda só a provisão dele', () => {
    const other = debtorGroups(list, cfg).find((g) => g.debtor === 'OUTRO');
    const result = simulateProvision(list, cfg, { [other?.key as string]: 'f90' });
    expect(result.simulatedCount).toBe(1);
    const line = result.lines.find((l) => l.group.debtor === 'OUTRO');
    // De "em dia" (0,14%) para a faixa de 61 a 90 dias (12,93%).
    close(line?.current.pct ?? null, 0.14);
    close(line?.simulated?.pct ?? null, 12.93);
    close(line?.delta ?? null, 500_000 * (0.1293 - 0.0014));
    close(result.delta, line?.delta ?? 0);
    // O outro devedor não se move.
    expect(result.lines.find((l) => l.group.debtor === 'MENDES')?.simulated).toBeNull();
  });

  it('o cenário calcula sobre o saldo consolidado do grupo', () => {
    // A faixa vale para todas as CCIs do devedor: simular CCI a CCI daria um número que a régua
    // nunca produziria.
    const mendes = debtorGroups(list, cfg).find((g) => g.debtor === 'MENDES');
    const result = simulateProvision(list, cfg, { [mendes?.key as string]: 'f360p' });
    close(
      result.lines.find((l) => l.group.debtor === 'MENDES')?.simulated?.provision ?? null,
      500_000,
    );
  });

  it('o cenário devolve o valor precificado', () => {
    const scenario = scenarioOfBand(1_000_000, SCALE.find((b) => b.id === 'f90') ?? SCALE[0]);
    close(scenario.provision, 129_300);
    close(scenario.priced, 870_700);
  });

  it('faixa inexistente é ignorada em vez de quebrar', () => {
    const groups = debtorGroups(list, cfg);
    const result = simulateProvision(list, cfg, { [groups[0].key]: 'faixa-que-nao-existe' });
    expect(result.simulatedCount).toBe(0);
    close(result.delta, 0);
  });
});

describe('escopo', () => {
  const list = [
    exposure({ id: '1', vehicle: 'A', dataBase: '2026-07-31' }),
    exposure({ id: '2', vehicle: 'B', dataBase: '2026-07-31' }),
  ];

  it('filtra por veículo, e nulo é a carteira toda', () => {
    expect(inScope(list, 'A')).toHaveLength(1);
    expect(inScope(list, null)).toHaveLength(2);
  });

  it('a data-base aparece quando vale para todo o escopo', () => {
    expect(dataBaseOf(list)).toEqual({ date: '2026-07-31', divergent: false });
  });

  it('com fechamentos diferentes a data some, em vez de mostrar um mês só', () => {
    const mixed = [list[0], exposure({ id: '3', dataBase: '2026-06-30' })];
    expect(dataBaseOf(mixed)).toEqual({ date: null, divergent: true });
  });

  it('a concentração mede o peso dos maiores devedores', () => {
    const l = [
      exposure({ id: '1', debtor: 'A', vehicle: 'F', balance: 800 }),
      exposure({ id: '2', debtor: 'B', vehicle: 'F', balance: 200 }),
    ];
    close(concentration(l, cfg, 1), 80);
    expect(concentration([], cfg, 5)).toBeNull();
  });
});
