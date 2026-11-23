import type { Book, LedgerEntry } from '../types/ledger.types';

import { bookAt } from './positionEngine';

export const DAILY_PROJECTION_VERSION = '1.0.0';

/** Aplica somente a diferença do livro entre a carteira-base e o dia da projeção. */
export function advanceBook(
  base: Book,
  entries: LedgerEntry[],
  knownAtBase: Date,
  date: string,
  now: Date,
): Book {
  // O saldo inicial do livro representa uma carteira existente, não uma movimentação.
  const movements = entries.filter((entry) => entry.kind !== 'saldo_inicial');
  const before = bookAt(movements, base.date, knownAtBase);
  const after = bookAt(movements, date, now);
  const holdings = new Map(base.holdings);
  for (const id of new Set([...before.holdings.keys(), ...after.holdings.keys()])) {
    const start = before.holdings.get(id);
    const end = after.holdings.get(id);
    const opening = base.holdings.get(id);
    const quantity = (opening?.quantity ?? 0) + (end?.quantity ?? 0) - (start?.quantity ?? 0);
    const cost = (opening?.cost ?? 0) + (end?.cost ?? 0) - (start?.cost ?? 0);
    if (Math.abs(quantity) < 1e-9) holdings.delete(id);
    else holdings.set(id, { quantity, cost });
  }
  return {
    date,
    holdings,
    cash: base.cash + after.cash - before.cash,
    receivables: base.receivables + after.receivables - before.receivables,
    payables: base.payables + after.payables - before.payables,
    quotas: base.quotas + after.quotas - before.quotas,
    entryCount: entries.filter(
      (entry) =>
        entry.kind !== 'saldo_inicial' &&
        entry.recordedAt <= now &&
        (entry.kind === 'estorno' || entry.tradeDate <= date) &&
        (entry.tradeDate > base.date || entry.recordedAt > knownAtBase),
    ).length,
  };
}
