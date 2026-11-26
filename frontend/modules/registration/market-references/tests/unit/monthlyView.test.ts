import { describe, expect, it } from 'vitest';

import type { MonthlyIndex } from '../../schemas/market.schemas';
import { monthlyRows, partialNote } from '../../utils/monthlyView';

const cdi: MonthlyIndex = {
  codigo: 'CDI',
  nome: 'CDI',
  meses: [
    { mes: '2025-12', valor: 1.12, parcial: false, ate: '2025-12-30' },
    { mes: '2026-01', valor: 1.16, parcial: false, ate: '2026-01-30' },
    { mes: '2026-03', valor: 0.95, parcial: false, ate: '2026-03-31' },
    { mes: '2026-11', valor: 0.4, parcial: true, ate: '2026-11-12' },
  ],
  anos: [
    { ano: 2025, valor: 1.12, meses: 1, parcial: false },
    { ano: 2026, valor: 2.5, meses: 3, parcial: true },
  ],
};

describe('quadro mensal', () => {
  it('um ano por linha, do mais recente ao mais antigo, com doze colunas', () => {
    const rows = monthlyRows(cdi);
    expect(rows.map((r) => r.year)).toEqual([2026, 2025]);
    expect(rows.every((r) => r.cells.length === 12)).toBe(true);
  });

  it('o mês sem ponto fica vazio, e não zero', () => {
    const [row2026] = monthlyRows(cdi);
    expect(row2026?.cells[0]).toEqual({ value: 1.16, partial: false });
    expect(row2026?.cells[1]).toBeNull();
    expect(row2026?.cells[2]).toEqual({ value: 0.95, partial: false });
    expect(row2026?.cells[10]).toEqual({ value: 0.4, partial: true });
  });

  it('traz o acumulado do ano, com a marca de parcial', () => {
    const rows = monthlyRows(cdi);
    expect(rows[0]?.total).toEqual({ value: 2.5, partial: true });
    expect(rows[1]?.total).toEqual({ value: 1.12, partial: false });
  });

  it('avisa do mês em andamento, e só quando há', () => {
    expect(partialNote(cdi)).toBe('CDI de 11/2026, até 12/11/2026: mês em andamento.');
    expect(
      partialNote({ ...cdi, meses: cdi.meses.map((m) => ({ ...m, parcial: false })) })
    ).toBeNull();
  });
});
