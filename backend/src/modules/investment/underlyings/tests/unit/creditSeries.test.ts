import { describe, expect, it } from 'vitest';

import { delinquencyByVehicle, delinquencySeries, type SeriesFact } from '../../utils/creditSeries';

const fact = (
  over: Partial<SeriesFact> & { instrumentId: string; dataBase: string },
): SeriesFact => ({
  vehicle: 'V',
  balance: 100,
  daysPastDue: 0,
  overdueAmount: null,
  ...over,
});

const close = (value: number, expected: number) =>
  expect(Math.abs(value - expected)).toBeLessThanOrEqual(1e-9);

describe('série mensal de inadimplência por faixa', () => {
  it('o percentual do saldo acima de 30, 60 e 90 dias, mês a mês', () => {
    const series = delinquencySeries(
      [
        fact({ instrumentId: 'a', dataBase: '2026-06-30', balance: 100, daysPastDue: 0 }),
        fact({ instrumentId: 'b', dataBase: '2026-06-30', balance: 100, daysPastDue: 45 }),
        fact({ instrumentId: 'c', dataBase: '2026-06-30', balance: 100, daysPastDue: 75 }),
        fact({ instrumentId: 'd', dataBase: '2026-06-30', balance: 100, daysPastDue: 120 }),
      ],
      'V',
    );
    const [point] = series.points;
    expect(point.month).toBe('2026-06');
    close(point.p30, 75);
    close(point.p60, 50);
    close(point.p90, 25);
  });

  it('90 dias exatos não são "acima de 90"', () => {
    const [point] = delinquencySeries(
      [fact({ instrumentId: 'a', dataBase: '2026-06-30', daysPastDue: 90 })],
      'V',
    ).points;
    close(point.p90, 0);
    close(point.p60, 100);
  });

  it('o mesmo contrato com duas data-bases no mês conta uma vez só, pela mais recente', () => {
    const [point] = delinquencySeries(
      [
        fact({ instrumentId: 'a', dataBase: '2026-07-28', balance: 100, daysPastDue: 100 }),
        fact({ instrumentId: 'a', dataBase: '2026-07-31', balance: 80, daysPastDue: 0 }),
      ],
      'V',
    ).points;
    expect(point.count).toBe(1);
    expect(point.balance).toBe(80);
    expect(point.dataBase).toBe('2026-07-31');
    close(point.p90, 0);
  });

  it('os meses saem em ordem, e o mês sem fato não aparece (a série não inventa ponto)', () => {
    const series = delinquencySeries(
      [
        fact({ instrumentId: 'a', dataBase: '2026-08-31' }),
        fact({ instrumentId: 'a', dataBase: '2026-05-31' }),
      ],
      'V',
    );
    expect(series.points.map((p) => p.month)).toEqual(['2026-05', '2026-08']);
  });

  it('o valor vencido é a parcela, não o contrato', () => {
    const [point] = delinquencySeries(
      [
        fact({
          instrumentId: 'a',
          dataBase: '2026-06-30',
          balance: 1000,
          daysPastDue: 200,
          overdueAmount: 50,
        }),
      ],
      'V',
    ).points;
    close(point.pctOverdue, 5);
    close(point.p90, 100);
  });

  it('saldo zero no mês não divide por zero', () => {
    const [point] = delinquencySeries(
      [fact({ instrumentId: 'a', dataBase: '2026-06-30', balance: 0, daysPastDue: 200 })],
      'V',
    ).points;
    close(point.p30, 0);
    close(point.pctOverdue, 0);
  });

  it('filtra por veículo, e nulo é a carteira toda', () => {
    const facts = [
      fact({
        instrumentId: 'a',
        vehicle: 'A',
        dataBase: '2026-06-30',
        balance: 100,
        daysPastDue: 100,
      }),
      fact({
        instrumentId: 'b',
        vehicle: 'B',
        dataBase: '2026-06-30',
        balance: 300,
        daysPastDue: 0,
      }),
    ];
    close(delinquencySeries(facts, 'A').points[0].p90, 100);
    close(delinquencySeries(facts, 'B').points[0].p90, 0);
    close(delinquencySeries(facts, null).points[0].p90, 25);
  });

  it('veículo ausente dá série vazia', () => {
    expect(
      delinquencySeries([fact({ instrumentId: 'a', dataBase: '2026-06-30' })], 'Z').points,
    ).toEqual([]);
  });

  it('uma série por veículo, do maior saldo para o menor, mais a da carteira', () => {
    const result = delinquencyByVehicle([
      fact({ instrumentId: 'a', vehicle: 'Pequeno', dataBase: '2026-06-30', balance: 10 }),
      fact({ instrumentId: 'b', vehicle: 'Grande', dataBase: '2026-06-30', balance: 1000 }),
      fact({ instrumentId: 'c', vehicle: null, dataBase: '2026-06-30', balance: 5 }),
    ]);
    expect(result.vehicles.map((s) => s.vehicle)).toEqual(['Grande', 'Pequeno']);
    expect(result.all.points[0].count).toBe(3);
  });
});
