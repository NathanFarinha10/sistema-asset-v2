import { describe, expect, it } from 'vitest';

import { compareProvisions, type ProvisionInput } from '../../utils/provisionComparison';

const p = (
  code: string | null,
  direction: string | null,
  value: number,
  date: string | null = null,
): ProvisionInput => ({ code, direction, date, value });

describe('provisões contra a carteira anterior', () => {
  it('a taxa que cresce todo dia é variação, não pagamento (DAMA, código 34 do BTG)', () => {
    const r = compareProvisions(
      [p('34', 'D', 33_609.2, '2026-09-08')],
      [p('34', 'D', 33_000, '2026-09-08')],
    );
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ status: 'alterado', previousValue: 33_000 });
    expect(r.rows[0].delta).toBeCloseTo(609.2, 6);
    expect(r.rows[0].deltaPct).toBeCloseTo((609.2 / 33_000) * 100, 6);
    expect(r.counts).toEqual({ entrou: 0, saiu: 0, alterado: 1, igual: 0 });
  });

  it('o que não existia entra e o que sumiu sai, sem dizer a causa', () => {
    const r = compareProvisions(
      [p('21', 'C', 817_815.12), p('34', 'D', 100, '2026-10-08')],
      [p('21', 'C', 817_815.12), p('2', 'D', 64, '2026-10-08')],
    );
    const byCode = Object.fromEntries(r.rows.map((row) => [row.code, row]));
    expect(byCode['21'].status).toBe('igual');
    expect(byCode['34']).toMatchObject({ status: 'entrou', previousValue: null, deltaPct: null });
    expect(byCode['2']).toMatchObject({ status: 'saiu', value: null, delta: -64, deltaPct: -100 });
    expect(r.counts).toEqual({ entrou: 1, saiu: 1, alterado: 0, igual: 1 });
  });

  it('a chave é código + sentido + vencimento: outro vencimento é outra linha', () => {
    const r = compareProvisions([p('34', 'D', 50, '2026-10-08')], [p('34', 'D', 50, '2026-09-08')]);
    expect(r.rows.map((row) => row.status).sort()).toEqual(['entrou', 'saiu']);
  });

  it('linhas de mesma chave casam pelo valor mais próximo', () => {
    const r = compareProvisions(
      [p('14', 'C', 1_000), p('14', 'C', 10)],
      [p('14', 'C', 11), p('14', 'C', 990)],
    );
    expect(r.rows.every((row) => row.status === 'alterado')).toBe(true);
    const big = r.rows.find((row) => row.value === 1_000);
    expect(big?.previousValue).toBe(990);
    const small = r.rows.find((row) => row.value === 10);
    expect(small?.previousValue).toBe(11);
  });

  it('a tolerância é absoluta: diferença de um milionésimo é igual', () => {
    const r = compareProvisions([p('8', 'D', 100.0000004)], [p('8', 'D', 100)]);
    expect(r.rows[0].status).toBe('igual');
  });

  it('o grupo soma o código e o sentido, hoje e na anterior, e leva a situação', () => {
    const r = compareProvisions(
      [p('999', 'C', 5_500_000), p('999', 'D', 29.16), p('999', 'D', 100), p('25', 'D', 10)],
      [p('999', 'C', 5_000_000), p('999', 'D', 29.16), p('12', 'C', 3)],
    );
    const group = (code: string, direction: string) =>
      r.groups.find((g) => g.code === code && g.direction === direction);
    expect(group('999', 'C')).toMatchObject({
      total: 5_500_000,
      previousTotal: 5_000_000,
      delta: 500_000,
      status: 'alterado',
    });
    expect(group('999', 'C')?.deltaPct).toBeCloseTo(10, 6);
    expect(group('999', 'D')).toMatchObject({ count: 2, previousCount: 1, status: 'alterado' });
    expect(group('25', 'D')).toMatchObject({ status: 'entrou', previousCount: 0, deltaPct: null });
    expect(group('12', 'C')).toMatchObject({
      status: 'saiu',
      total: 0,
      previousTotal: 3,
      count: 0,
    });
  });

  it('a ordem: a pagar antes de a receber e, em cada sentido, o maior valor primeiro', () => {
    const r = compareProvisions(
      [p('1', 'C', 5), p('2', 'D', 10), p('3', 'D', 900), p('4', 'C', 7_000)],
      [],
    );
    expect(r.groups.map((g) => g.code)).toEqual(['3', '2', '4', '1']);
    expect(r.rows.map((row) => row.code)).toEqual(['3', '2', '4', '1']);
  });

  it('o total a pagar e a receber, hoje e na anterior', () => {
    const r = compareProvisions(
      [p('1', 'D', 100), p('2', 'D', 50), p('3', 'C', 10)],
      [p('1', 'D', 90), p('3', 'C', 40)],
    );
    expect(r.totals.payable).toEqual({ today: 150, previous: 90, delta: 60 });
    expect(r.totals.receivable).toEqual({ today: 10, previous: 40, delta: -30 });
  });

  it('sem carteira anterior não há com o que comparar: sem situação nem variação', () => {
    const r = compareProvisions([p('34', 'D', 100), p('34', 'D', 40), p('21', 'C', 7)], null);
    expect(r.hasPrevious).toBe(false);
    expect(r.rows.every((row) => row.status === null && row.delta === null)).toBe(true);
    expect(r.groups.find((g) => g.code === '34')).toMatchObject({
      count: 2,
      total: 140,
      previousTotal: null,
      status: null,
    });
    expect(r.totals.payable).toEqual({ today: 140, previous: null, delta: null });
    expect(r.counts).toEqual({ entrou: 0, saiu: 0, alterado: 0, igual: 0 });
  });

  it('sem provisões nos dois lados não há nada', () => {
    const r = compareProvisions([], []);
    expect(r.rows).toEqual([]);
    expect(r.groups).toEqual([]);
  });

  it('a provisão sem código nem sentido também é comparada', () => {
    const r = compareProvisions([p(null, null, 5)], [p(null, null, 4)]);
    expect(r.rows[0]).toMatchObject({ status: 'alterado', delta: 1 });
  });
});
