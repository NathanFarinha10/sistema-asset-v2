import { describe, expect, it } from 'vitest';

import type { Book, LedgerEntry } from '../../types/ledger.types';
import { advanceBook } from '../../utils/dailyProjection';

const base: Book = {
  date: '2026-11-17',
  holdings: new Map([['ativo', { quantity: 10, cost: 100 }]]),
  cash: 100,
  receivables: 0,
  payables: 0,
  quotas: 10,
  entryCount: 0,
};
const before = new Date('2026-11-17T21:00:00Z');
const now = new Date('2026-11-19T21:00:00Z');

function entry(
  id: string,
  tradeDate: string,
  recordedAt: Date,
  overrides: Partial<LedgerEntry> = {},
): LedgerEntry {
  return {
    id,
    fundId: 'fundo',
    classId: 'classe',
    tradeDate,
    recordedAt,
    kind: 'compra',
    legs: [
      { account: 'ativo', instrumentId: 'ativo', quantity: 2, amount: 20 },
      { account: 'caixa', amount: -20 },
    ],
    settlementDate: null,
    description: '',
    reversesId: null,
    recordedBy: null,
    source: 'boleta',
    reconstruction: false,
    ...overrides,
  };
}

describe('projeção diária', () => {
  it('mantém a carteira-base e aplica somente os lançamentos novos que valem na data', () => {
    const entries = [
      entry('inicial', '2026-11-18', before, { kind: 'saldo_inicial' }),
      entry('já conhecido', '2026-11-17', before),
      entry('novo', '2026-11-18', now),
      entry('futuro', '2026-11-20', now),
    ];
    const projected = advanceBook(base, entries, before, '2026-11-19', now);
    expect(projected.holdings.get('ativo')).toEqual({ quantity: 12, cost: 120 });
    expect(projected.cash).toBe(80);
    expect(base.holdings.get('ativo')?.quantity).toBe(10);
  });

  it('inclui o efeito de um estorno conhecido depois da carteira-base', () => {
    const original = entry('compra', '2026-11-17', before);
    const reversed = entry('estorno', '2026-11-18', now, {
      kind: 'estorno',
      reversesId: original.id,
      legs: [],
    });
    const projected = advanceBook(base, [original, reversed], before, '2026-11-19', now);
    expect(projected.holdings.get('ativo')?.quantity).toBe(8);
    expect(projected.cash).toBe(120);
  });
});
