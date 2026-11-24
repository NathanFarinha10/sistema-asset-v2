import { describe, expect, it } from 'vitest';

import {
  DEFAULT_CONFIGURATION,
  DEFAULT_PDD_SCALE as SCALE,
  type CreditConfiguration,
} from '../../utils/creditMethodology';
import {
  bandOfDays,
  contagionKey,
  isEligible,
  normalizeName,
  portfolioProvision,
  provisionOf,
  scaleOfVehicle,
  worstDaysOfGroup,
} from '../../utils/creditProvision';
import { config as base, exposure } from '../support/exposure';

/** Portado de `tests/cci-pdd.test.ts` do sistema anterior (pacote gestao-de-ccis). */
const close = (value: number | null, expected: number, tolerance = 1e-6) =>
  expect(Math.abs((value as number) - expected)).toBeLessThanOrEqual(tolerance);

describe('régua de provisão', () => {
  it('tem as 15 faixas do original, sem buraco entre elas', () => {
    expect(SCALE).toHaveLength(15);
    for (let i = 1; i < SCALE.length; i++) {
      expect(SCALE[i].min).toBe((SCALE[i - 1].max as number) + 1);
    }
  });

  it('os percentuais são exatamente os calibrados', () => {
    // Trava a curva inteira: ela é irregular de propósito, e um ajuste acidental num degrau mudaria
    // a provisão da carteira sem alarde.
    expect(SCALE.map((band) => band.pct)).toEqual([
      0.14, 2.17, 4.71, 4.98, 12.93, 28.56, 35.26, 50.32, 55.86, 62.25, 94.96, 95.34, 98.38, 100,
      100,
    ]);
  });

  it('a faixa de perda esperada cobre o crédito em dia', () => {
    expect(bandOfDays(0, SCALE).id).toBe('pe');
    expect(bandOfDays(-5, SCALE).id).toBe('pe');
    close(bandOfDays(0, SCALE).pct, 0.14);
  });

  it('acima de 360 dias não tem teto', () => {
    expect(bandOfDays(5000, SCALE).id).toBe('f360p');
    close(bandOfDays(5000, SCALE).pct, 100);
  });

  it('as bordas de cada faixa caem do lado certo', () => {
    expect(bandOfDays(1, SCALE).id).toBe('f15');
    expect(bandOfDays(15, SCALE).id).toBe('f15');
    expect(bandOfDays(16, SCALE).id).toBe('f30');
    expect(bandOfDays(90, SCALE).id).toBe('f90');
    expect(bandOfDays(91, SCALE).id).toBe('f120');
  });

  it('salta de 62,25% para 94,96% entre 240 e 270 dias', () => {
    expect(bandOfDays(240, SCALE).pct).toBe(62.25);
    expect(bandOfDays(241, SCALE).pct).toBe(94.96);
  });

  it('a provisão não olha a garantia: 245 dias provisionam igual com LTV de 20% e de 130%', () => {
    // Decisão de 24/11/2026: a régua entra como a versão 1.0, e o comitê recalibra em versão nova.
    const lowLtv = exposure({ id: 'a', balance: 1000, collateralValue: 5000, daysPastDue: 245 });
    const highLtv = exposure({ id: 'b', balance: 1300, collateralValue: 1000, daysPastDue: 245 });
    expect(provisionOf(lowLtv, [lowLtv], base).pct).toBe(94.96);
    expect(provisionOf(highLtv, [highLtv], base).pct).toBe(94.96);
  });
});

describe('régua por veículo', () => {
  it('noProvision zera o veículo inteiro, sem contaminar os outros', () => {
    const config: CreditConfiguration = {
      ...base,
      vehicleScales: { 'HIGH REALTY LTDA': { noProvision: true } },
    };
    expect(scaleOfVehicle('HIGH REALTY LTDA', config).every((band) => band.pct === 0)).toBe(true);
    expect(scaleOfVehicle('FIDC HIGH BRAVE', config)).toEqual(SCALE);
  });

  it('a sobrescrita troca só as faixas informadas', () => {
    const config: CreditConfiguration = { ...base, vehicleScales: { X: { pcts: { f90: 20 } } } };
    const scale = scaleOfVehicle('X', config);
    close(scale.find((b) => b.id === 'f90')?.pct ?? null, 20);
    close(scale.find((b) => b.id === 'f60')?.pct ?? null, 4.98, 1e-9);
  });
});

describe('arrasto entre CCIs do mesmo devedor', () => {
  it('o pior atraso do grupo manda', () => {
    // O caso real da carteira: dez CCIs do mesmo devedor num veículo, com atrasos de 0 e 21 dias.
    const portfolio = [
      exposure({
        id: '1',
        debtor: 'MENDES',
        vehicle: 'FIDC HIGH BRAVE',
        daysPastDue: 0,
        balance: 100_000,
      }),
      exposure({
        id: '2',
        debtor: 'MENDES',
        vehicle: 'FIDC HIGH BRAVE',
        daysPastDue: 21,
        balance: 100_000,
      }),
    ];
    const result = provisionOf(portfolio[0], portfolio, base);
    expect(result.days).toBe(21);
    expect(result.ownDays).toBe(0);
    expect(result.band.id).toBe('f30');
    expect(result.dragged).toBe(true);
    close(result.dragEffect, (100_000 * (4.71 - 0.14)) / 100);
  });

  it('com arrasto por veículo, devedor em veículos diferentes não contamina', () => {
    const portfolio = [
      exposure({ id: '1', debtor: 'MENDES', vehicle: 'FUNDO A', daysPastDue: 0, balance: 100_000 }),
      exposure({
        id: '2',
        debtor: 'MENDES',
        vehicle: 'FUNDO B',
        daysPastDue: 300,
        balance: 100_000,
      }),
    ];
    expect(provisionOf(portfolio[0], portfolio, base).days).toBe(0);
  });

  it('sem arrasto por veículo, contamina a carteira toda', () => {
    const config = { ...base, contagionByVehicle: false };
    const portfolio = [
      exposure({ id: '1', debtor: 'MENDES', vehicle: 'FUNDO A', daysPastDue: 0, balance: 100_000 }),
      exposure({
        id: '2',
        debtor: 'MENDES',
        vehicle: 'FUNDO B',
        daysPastDue: 300,
        balance: 100_000,
      }),
    ];
    expect(provisionOf(portfolio[0], portfolio, config).days).toBe(300);
  });

  it('CCI sem devedor não arrasta nem é arrastada', () => {
    const portfolio = [
      exposure({ id: '1', debtor: null, vehicle: 'F', daysPastDue: 0, balance: 100_000 }),
      exposure({ id: '2', debtor: null, vehicle: 'F', daysPastDue: 900, balance: 100_000 }),
    ];
    expect(worstDaysOfGroup(portfolio[0], portfolio, base)).toBe(0);
    expect(contagionKey(portfolio[0], true)).not.toBe(contagionKey(portfolio[1], true));
  });

  it('o nome do devedor casa mesmo com acento e caixa diferentes', () => {
    expect(normalizeName('José  da SILVA')).toBe(normalizeName('jose da silva'));
    const portfolio = [
      exposure({ id: '1', debtor: 'José da Silva', vehicle: 'F', daysPastDue: 0, balance: 1000 }),
      exposure({ id: '2', debtor: 'JOSE DA SILVA', vehicle: 'F', daysPastDue: 100, balance: 1000 }),
    ];
    expect(worstDaysOfGroup(portfolio[0], portfolio, base)).toBe(100);
  });
});

describe('provisão da carteira', () => {
  const portfolio = [
    exposure({ id: '1', debtor: 'A', vehicle: 'F', daysPastDue: 0, balance: 1_000_000 }),
    exposure({ id: '2', debtor: 'A', vehicle: 'F', daysPastDue: 100, balance: 1_000_000 }),
    exposure({ id: '3', debtor: 'B', vehicle: 'F', daysPastDue: 0, balance: 1_000_000 }),
  ];

  it('soma saldo e provisão, e separa o efeito do arrasto', () => {
    const result = portfolioProvision(portfolio, portfolio, base);
    close(result.balance, 3_000_000);
    // 1 e 2 provisionam a 28,56% (faixa 91–120, arrasto); 3, a 0,14%.
    close(result.provision, 1_000_000 * 0.2856 * 2 + 1_000_000 * 0.0014);
    // Sem arrasto, a 1 provisionaria a 0,14%.
    close(result.dragEffect, 1_000_000 * (0.2856 - 0.0014));
    expect(result.dragged).toBe(1);
  });

  it('o percentual é sobre o saldo, e o líquido desconta a provisão', () => {
    const result = portfolioProvision(portfolio, portfolio, base);
    close(result.pct, (result.provision / result.balance) * 100, 1e-9);
    close(result.net, result.balance - result.provision);
  });

  it('carteira vazia não divide por zero', () => {
    const result = portfolioProvision([], [], base);
    close(result.balance, 0);
    close(result.pct, 0);
    expect(result.byBand).toHaveLength(0);
  });

  it('as faixas saem na ordem da régua', () => {
    const result = portfolioProvision(portfolio, portfolio, base);
    const order = result.byBand.map((b) => b.band.id);
    expect(order).toEqual(SCALE.filter((b) => order.includes(b.id)).map((b) => b.id));
  });

  it('o percentual por faixa é o efetivo: com veículo sem PDD, a faixa não mostra 0%', () => {
    // O sistema anterior guardava a faixa da PRIMEIRA CCI e mostrava 0% onde a faixa provisiona
    // quase tudo, porque a primeira era de um veículo sem PDD.
    const config: CreditConfiguration = {
      ...base,
      vehicleScales: { SEM: { noProvision: true } },
    };
    const list = [
      exposure({ id: '1', debtor: 'X', vehicle: 'SEM', daysPastDue: 500, balance: 100 }),
      exposure({ id: '2', debtor: 'Y', vehicle: 'COM', daysPastDue: 500, balance: 900 }),
    ];
    const band = portfolioProvision(list, list, config).byBand.find((b) => b.band.id === 'f360p');
    expect(band?.count).toBe(2);
    close(band?.effectivePct ?? null, 90, 1e-9);
    expect(band?.band.pct).toBe(100);
  });
});

describe('elegibilidade', () => {
  it('mais de 90 dias de atraso torna inelegível', () => {
    expect(isEligible(exposure({ id: 'a', daysPastDue: 91 }), base)).toBe(false);
    expect(isEligible(exposure({ id: 'b', daysPastDue: 90 }), base)).toBe(true);
  });

  it('LTV acima de 100% torna inelegível', () => {
    expect(isEligible(exposure({ id: 'a', balance: 1100, collateralValue: 1000 }), base)).toBe(
      false,
    );
    expect(isEligible(exposure({ id: 'b', balance: 900, collateralValue: 1000 }), base)).toBe(true);
  });

  it('sem garantia informada, o LTV não reprova', () => {
    // Ausência de laudo não é subcolateralização: são coisas diferentes.
    expect(isEligible(exposure({ id: 'a', balance: 1000, collateralValue: null }), base)).toBe(
      true,
    );
  });

  it('a decisão do analista prevalece nos dois sentidos', () => {
    expect(isEligible(exposure({ id: 'a', daysPastDue: 900, manualEligible: true }), base)).toBe(
      true,
    );
    expect(isEligible(exposure({ id: 'b', daysPastDue: 0, manualEligible: false }), base)).toBe(
      false,
    );
  });

  it('os cortes são da metodologia, não do código', () => {
    const config: CreditConfiguration = {
      ...DEFAULT_CONFIGURATION,
      methodology: {
        ...DEFAULT_CONFIGURATION.methodology,
        eligibility: { maxDaysPastDue: 30, maxLtv: 80 },
      },
    };
    expect(isEligible(exposure({ id: 'a', daysPastDue: 45 }), config)).toBe(false);
    expect(isEligible(exposure({ id: 'b', balance: 900, collateralValue: 1000 }), config)).toBe(
      false,
    );
  });
});
