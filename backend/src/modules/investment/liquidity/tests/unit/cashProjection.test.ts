import { describe, expect, it } from 'vitest';

import {
  addDays,
  estimateFromQuotas,
  monthLabel,
  projectCash,
  queueItemOfFlow,
  upcoming,
  type QueueItem,
} from '../../utils/cashProjection';

/** Os testes de `resgates.test` do sistema anterior (pacote controle), com os mesmos números. */

const TODAY = '2026-08-28';

const item = (over: Partial<QueueItem>): QueueItem => ({
  id: 'r1',
  kind: 'resgate',
  clientName: 'XP INVESTIMENTOS 14917294',
  settlementDate: '2026-09-10',
  amount: 100_000,
  status: 'previsto',
  ...over,
});

const project = (items: QueueItem[], over: Partial<Parameters<typeof projectCash>[0]> = {}) =>
  projectCash({
    openingCash: 2_217_298.9,
    netAssets: 81_160_114.88,
    items,
    considerPlan: true,
    minCashPct: 5,
    today: TODAY,
    ...over,
  });

describe('a fila nasce da captação lançada em Movimentações', () => {
  const flow = { id: 'f1', label: null, offering: null, date: '2026-09-10', amount: 250_000 };

  it('resgate lançado vira resgate previsto, com o nome padrão sem rótulo', () => {
    expect(queueItemOfFlow({ ...flow, kind: 'resgate' })).toEqual({
      id: 'f1',
      kind: 'resgate',
      clientName: 'Resgate',
      settlementDate: '2026-09-10',
      amount: 250_000,
      status: 'previsto',
    });
  });

  it('aporte vira entrada, nomeada pelo rótulo ou pela oferta', () => {
    expect(queueItemOfFlow({ ...flow, kind: 'aporte', offering: '5ª emissão' }).clientName).toBe(
      '5ª emissão',
    );
    expect(queueItemOfFlow({ ...flow, kind: 'aporte', label: 'Aporte X' })).toMatchObject({
      kind: 'entrada',
      clientName: 'Aporte X',
    });
  });

  it('o resgate lançado tira caixa na projeção', () => {
    const result = project([queueItemOfFlow({ ...flow, kind: 'resgate' })]);
    expect(result.totalRedemptions).toBe(-250_000);
    expect(result.finalBalance).toBe(2_217_298.9 - 250_000);
  });
});

describe('datas e estimativas', () => {
  it('soma dias corridos sem escorregar de mês', () => {
    expect(addDays('2026-08-28', 4)).toBe('2026-09-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('estima o financeiro do resgate total pela cota', () => {
    expect(estimateFromQuotas(1000, 101.877307)).toBeCloseTo(101_877.31, 2);
    expect(estimateFromQuotas(0, 100)).toBeNull();
    expect(estimateFromQuotas(1000, null)).toBeNull();
  });

  it('rótulo de mês no formato da planilha', () => {
    expect(monthLabel('2026-09')).toBe('set/26');
    expect(monthLabel('2027-01')).toBe('jan/27');
  });
});

describe('escada de caixa', () => {
  it('a abertura é o caixa de hoje e não move nada', () => {
    const p = project([]);
    expect(p.rows).toHaveLength(1);
    expect(p.rows[0].kind).toBe('abertura');
    expect(p.finalBalance).toBeCloseTo(2_217_298.9, 2);
  });

  it('resgates saem do caixa na ordem da liquidação', () => {
    const p = project([
      item({ id: 'b', settlementDate: '2026-09-11', amount: 400_000 }),
      item({ id: 'a', settlementDate: '2026-09-10', amount: 100_000 }),
    ]);
    expect(p.rows.map((r) => r.id)).toEqual(['abertura', 'a', 'b']);
    expect(p.rows[1].balance).toBeCloseTo(2_117_298.9, 2);
    expect(p.rows[2].balance).toBeCloseTo(1_717_298.9, 2);
    expect(p.totalRedemptions).toBeCloseTo(-500_000, 2);
  });

  it('entrada do plano de ação soma ao caixa', () => {
    const p = project([
      item({ id: 'a', amount: 1_000_000 }),
      item({ id: 'e', kind: 'entrada', clientName: 'RESGATE REAL INVESTOR 1', amount: 2_000_000 }),
    ]);
    expect(p.totalInflows).toBeCloseTo(2_000_000, 2);
    expect(p.finalBalance).toBeCloseTo(3_217_298.9, 2);
  });

  it('desligar o plano de ação tira as entradas e piora o mínimo', () => {
    const items = [
      item({ id: 'a', settlementDate: '2026-09-15', amount: 3_000_000 }),
      item({ id: 'e', kind: 'entrada', settlementDate: '2026-09-10', amount: 2_000_000 }),
    ];
    const withPlan = project(items);
    const without = project(items, { considerPlan: false });
    expect(withPlan.minimum).toBeCloseTo(1_217_298.9, 2);
    expect(without.minimum).toBeCloseTo(-782_701.1, 2);
    expect(without.ruptureDate).toBe('2026-09-15');
    expect(withPlan.ruptureDate).toBeNull();
  });

  it('a fila conta resgates; a entrada do plano é contada à parte', () => {
    const p = project([
      item({ id: 'a' }),
      item({ id: 'b', amount: 200_000 }),
      item({ id: 'e', kind: 'entrada', amount: 500_000 }),
    ]);
    expect(p.queuedRedemptions).toBe(2);
    expect(p.queuedInflows).toBe(1);
  });

  it('liquidado e cancelado ficam fora, senão a saída conta duas vezes (regra 8)', () => {
    const p = project([
      item({ id: 'a', status: 'liquidado', amount: 500_000 }),
      item({ id: 'b', status: 'cancelado', amount: 700_000 }),
      item({ id: 'c' }),
    ]);
    expect(p.queuedRedemptions).toBe(1);
    expect(p.totalRedemptions).toBeCloseTo(-100_000, 2);
  });

  it('liquidação vencida e ainda prevista continua pesando, marcada (regra 9)', () => {
    const p = project([item({ id: 'a', settlementDate: '2026-08-26' })]);
    expect(p.overdue).toBe(1);
    expect(p.rows[1].overdue).toBe(true);
    expect(p.finalBalance).toBeCloseTo(2_117_298.9, 2);
  });

  it('data de liquidação fora do formato não entra', () => {
    const p = project([
      item({ id: 'a', settlementDate: '' }),
      item({ id: 'b', settlementDate: '26/08/2026' }),
    ]);
    expect(p.queuedRedemptions).toBe(0);
  });
});

describe('indicadores de folga', () => {
  it('o mínimo e a data dele são o pior ponto da escada', () => {
    const p = project([
      item({ id: 'a', settlementDate: '2026-09-14', amount: 1_000_000 }),
      item({ id: 'e', kind: 'entrada', settlementDate: '2026-09-28', amount: 5_000_000 }),
    ]);
    expect(p.minimum).toBeCloseTo(1_217_298.9, 2);
    expect(p.minimumDate).toBe('2026-09-14');
    expect(p.finalBalance).toBeCloseTo(6_217_298.9, 2);
  });

  it('sem fila, o mínimo é o caixa de hoje (regra 11)', () => {
    const p = project([]);
    expect(p.minimum).toBeCloseTo(2_217_298.9, 2);
    expect(p.minimumDate).toBe(TODAY);
  });

  it('o limite de caixa é o mínimo menos o colchão da política', () => {
    const p = project([item({ id: 'a', settlementDate: '2026-09-24', amount: 786_466.27 })]);
    expect(p.policyValue).toBeCloseTo(4_058_005.74, 0);
    expect(p.minimum).toBeCloseTo(1_430_832.63, 0);
    expect(Math.abs(p.cashLimit - -2_627_173.11)).toBeLessThan(1);
    expect(p.minimumPctNetAssets).toBeCloseTo(1.76, 1);
  });

  it('política zerada não gera colchão nem falso alarme', () => {
    const p = project([item({ id: 'a' })], { minCashPct: 0 });
    expect(p.policyValue).toBe(0);
    expect(p.cashLimit).toBeGreaterThan(0);
  });

  it('a ruptura é a primeira data em que o saldo fica negativo', () => {
    const p = project([
      item({ id: 'a', settlementDate: '2026-09-10', amount: 2_000_000 }),
      item({ id: 'b', settlementDate: '2026-09-20', amount: 1_000_000 }),
      item({ id: 'c', settlementDate: '2026-10-01', amount: 500_000 }),
    ]);
    expect(p.ruptureDate).toBe('2026-09-20');
  });
});

describe('resumo mensal', () => {
  it('agrupa por mês e fecha com o saldo da última linha', () => {
    const p = project([
      item({ id: 'a', settlementDate: '2026-08-31', amount: 11_655.45 }),
      item({ id: 'b', settlementDate: '2026-09-01', amount: 100_000 }),
      item({ id: 'c', settlementDate: '2026-09-10', amount: 200_000 }),
      item({ id: 'e', kind: 'entrada', settlementDate: '2026-09-28', amount: 1_000_000 }),
    ]);
    expect(p.months.map((m) => m.label)).toEqual(['ago/26', 'set/26']);
    expect(p.months[0].redemptions).toBeCloseTo(-11_655.45, 2);
    expect(p.months[0].balance).toBeCloseTo(2_205_643.45, 2);
    expect(p.months[1].redemptions).toBeCloseTo(-300_000, 2);
    expect(p.months[1].inflows).toBeCloseTo(1_000_000, 2);
    expect(p.months[1].balance).toBeCloseTo(2_905_643.45, 2);
  });

  it('mês sem movimento repete o saldo anterior', () => {
    const p = project([
      item({ id: 'a', settlementDate: '2026-09-10' }),
      item({ id: 'b', settlementDate: '2026-12-10' }),
    ]);
    expect(p.months.map((m) => m.label)).toEqual(['set/26', 'out/26', 'nov/26', 'dez/26']);
    expect(p.months[1].balance).toBeCloseTo(2_117_298.9, 2);
    expect(p.months[2].balance).toBeCloseTo(2_117_298.9, 2);
    expect(p.months[3].balance).toBeCloseTo(2_017_298.9, 2);
  });

  it('a série atravessa a virada do ano', () => {
    const p = project([
      item({ id: 'a', settlementDate: '2026-11-10', amount: 50_000 }),
      item({ id: 'b', settlementDate: '2027-02-10', amount: 50_000 }),
    ]);
    expect(p.months.map((m) => m.label)).toEqual(['nov/26', 'dez/26', 'jan/27', 'fev/27']);
  });
});

describe('fila', () => {
  it('os próximos dias trazem só resgate previsto dentro da janela', () => {
    const items = [
      item({ id: 'a', settlementDate: '2026-09-10' }),
      item({ id: 'b', settlementDate: '2026-12-10' }),
      item({ id: 'c', settlementDate: '2026-09-05', status: 'liquidado' }),
      item({ id: 'e', kind: 'entrada', settlementDate: '2026-09-08' }),
    ];
    expect(upcoming(items, TODAY, 30).map((x) => x.id)).toEqual(['a']);
  });
});
