import { describe, expect, it } from 'vitest';

import { AppError } from '@shared/errors';

import {
  applyPlan,
  findAsOf,
  listAsOf,
  planEndValidity,
  planRecordFact,
  type BitemporalRow,
} from './index';

// Tabela de exemplo, em memória: o PU de um instrumento fictício.
interface Price {
  unitPrice: number;
}

const day = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const INSTRUMENT = 'instrumento-exemplo';

function createTable() {
  let rows: BitemporalRow<Price>[] = [];
  let sequence = 0;
  const nextRowId = () => `linha-${++sequence}`;

  return {
    get rows() {
      return rows;
    },
    record(unitPrice: number, validFrom: string, knownAt: string, validTo?: string) {
      const plan = planRecordFact(rows, {
        entityId: INSTRUMENT,
        data: { unitPrice },
        validFrom: day(validFrom),
        validTo: validTo ? day(validTo) : null,
        knownAt: day(knownAt),
      });
      rows = applyPlan(rows, plan, nextRowId);
    },
    end(validTo: string, knownAt: string) {
      const plan = planEndValidity(rows, {
        entityId: INSTRUMENT,
        validTo: day(validTo),
        knownAt: day(knownAt),
      });
      rows = applyPlan(rows, plan, nextRowId);
    },
    priceAt(validAt: string, knownAt: string): number | null {
      const row = findAsOf(rows, INSTRUMENT, { validAt: day(validAt), knownAt: day(knownAt) });
      return row?.data.unitPrice ?? null;
    },
  };
}

describe('tabela bitemporal (ADR 0004)', () => {
  it('lê o fato vigente na data, como sabido na data de conhecimento', () => {
    const table = createTable();
    table.record(100, '2026-06-01', '2026-06-02');

    expect(table.priceAt('2026-06-10', '2026-06-10')).toBe(100);
    expect(table.priceAt('2026-05-31', '2026-06-10')).toBeNull();
    // Antes de 02/06 o sistema ainda não sabia do preço.
    expect(table.priceAt('2026-06-01', '2026-06-01')).toBeNull();
  });

  it('corrige sem apagar: o que se sabia antes continua consultável', () => {
    const table = createTable();
    table.record(100, '2026-06-01', '2026-06-02');
    table.record(105, '2026-06-15', '2026-07-05');

    // Hoje sabemos que a partir de 15/06 o preço era 105…
    expect(table.priceAt('2026-06-20', '2026-07-10')).toBe(105);
    expect(table.priceAt('2026-06-10', '2026-07-10')).toBe(100);
    // …mas a ata de 01/07 reabre com o número que se via em 01/07.
    expect(table.priceAt('2026-06-20', '2026-07-01')).toBe(100);
  });

  it('nunca remove linha, só fecha o conhecimento', () => {
    const table = createTable();
    table.record(100, '2026-06-01', '2026-06-02');
    const original = table.rows[0];

    table.record(105, '2026-06-15', '2026-07-05');

    expect(table.rows).toHaveLength(3);
    const closed = table.rows.find((row) => row.rowId === original.rowId);
    expect(closed?.knownTo).toEqual(day('2026-07-05'));
    expect(closed?.data).toEqual(original.data);
  });

  it('corrigir um trecho do meio preserva o antes e o depois', () => {
    const table = createTable();
    table.record(100, '2026-06-01', '2026-06-02');
    table.record(90, '2026-06-10', '2026-06-25', '2026-06-20');

    expect(table.priceAt('2026-06-05', '2026-06-30')).toBe(100);
    expect(table.priceAt('2026-06-15', '2026-06-30')).toBe(90);
    expect(table.priceAt('2026-06-25', '2026-06-30')).toBe(100);
  });

  it('encerrar a vigência é o DELETE bitemporal', () => {
    const table = createTable();
    table.record(100, '2026-06-01', '2026-06-02');
    table.end('2026-09-30', '2026-10-01');

    expect(table.priceAt('2026-09-29', '2026-10-02')).toBe(100);
    expect(table.priceAt('2026-10-01', '2026-10-02')).toBeNull();
    // Quem olha como se sabia em 30/09 ainda vê a vigência aberta.
    expect(table.priceAt('2026-10-15', '2026-09-30')).toBe(100);
  });

  it('lista uma linha por entidade na data pedida', () => {
    const table = createTable();
    table.record(100, '2026-06-01', '2026-06-02');
    table.record(105, '2026-06-15', '2026-07-05');

    const visible = listAsOf(table.rows, {
      validAt: day('2026-06-20'),
      knownAt: day('2026-07-10'),
    });
    expect(visible).toHaveLength(1);
    expect(visible[0].data.unitPrice).toBe(105);
  });

  it('recusa vigência que termina antes de começar', () => {
    const table = createTable();
    expect(() => table.record(100, '2026-06-10', '2026-06-11', '2026-06-01')).toThrow(AppError);
  });

  it('recusa encerrar o que não está vigente', () => {
    const table = createTable();
    expect(() => table.end('2026-09-30', '2026-10-01')).toThrow(AppError);
  });
});
