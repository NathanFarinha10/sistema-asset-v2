import { describe, expect, it } from 'vitest';

import type { Book, LedgerEntry } from '../../types/ledger.types';
import { entriesFromBoleta, type Boleta } from '../../utils/boleta';
import { bookAt } from '../../utils/positionEngine';

const book = (over: Partial<Book> = {}): Book => ({
  date: '2026-09-24',
  holdings: new Map([['i-recd', { quantity: 181_912, cost: 991_420.4 }]]),
  cash: 1_000,
  receivables: 0,
  payables: 0,
  quotas: 5_537_031,
  entryCount: 1,
  ...over,
});

const boleta = (over: Partial<Boleta>): Boleta => ({
  kind: 'compra',
  tradeDate: '2026-09-25',
  settlementDate: '2026-09-29',
  instrumentId: 'i-recd',
  quantity: 1_000,
  unitPrice: 5.45,
  costs: 2.5,
  description: 'Nota 123 · RECD11',
  ...over,
});

const asEntries = (drafts: ReturnType<typeof entriesFromBoleta>): LedgerEntry[] =>
  drafts.ok
    ? drafts.entries.map((draft, i) => ({
        ...draft,
        id: `b-${i}`,
        fundId: 'f',
        classId: 'c',
        reversesId: null,
        recordedAt: new Date('2026-09-25T18:00:00Z'),
        recordedBy: null,
        source: 'boleta',
        reconstruction: false,
      }))
    : [];

describe('da boleta ao livro', () => {
  it('compra em D+2: a quantidade entra no dia; o valor fica a pagar até liquidar', () => {
    const result = entriesFromBoleta(boleta({}), book());
    expect(result).toMatchObject({ ok: true, grossAmount: 5_450, netAmount: 5_452.5 });
    if (!result.ok) return;
    expect(result.entries.map((e) => [e.kind, e.tradeDate])).toEqual([
      ['compra', '2026-09-25'],
      ['liquidacao', '2026-09-29'],
    ]);
    const entries = asEntries(result);
    const onTrade = bookAt(entries, '2026-09-26', new Date('2027-01-01'));
    expect(onTrade.holdings.get('i-recd')?.quantity).toBe(1_000);
    expect(onTrade.payables).toBe(5_452.5);
    expect(onTrade.cash).toBe(0);
    const settled = bookAt(entries, '2026-09-29', new Date('2027-01-01'));
    expect(settled.payables).toBe(0);
    expect(settled.cash).toBe(-5_452.5);
  });

  it('liquidação no mesmo dia é um lançamento só, direto no caixa', () => {
    const result = entriesFromBoleta(boleta({ settlementDate: '2026-09-25' }), book());
    expect(result.ok && result.entries).toHaveLength(1);
    expect(result.ok && result.entries[0].legs[1]).toEqual({ account: 'caixa', amount: -5_452.5 });
  });

  it('venda baixa o custo médio e desconta os custos do valor a receber', () => {
    const result = entriesFromBoleta(
      boleta({ kind: 'venda', quantity: 40_740, unitPrice: 5.4, costs: 10 }),
      book(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [sale] = result.entries;
    const averageCost = 991_420.4 / 181_912;
    expect(sale.legs[0]).toMatchObject({ quantity: -40_740 });
    expect(sale.legs[0].amount).toBeCloseTo(-averageCost * 40_740, 1);
    expect(sale.legs[1]).toEqual({ account: 'a_receber', amount: 219_986 });
  });

  it('vender mais do que o livro tem é recusado, com a quantidade disponível', () => {
    const result = entriesFromBoleta(boleta({ kind: 'venda', quantity: 200_000 }), book());
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.problems[0]).toContain('181912');
  });

  it('aplicação e resgate mexem em cotas e caixa; resgate em D+n fica a pagar', () => {
    const subscription = entriesFromBoleta(
      boleta({ kind: 'aplicacao', instrumentId: null, quantity: 1_000, unitPrice: 6.87, costs: 0 }),
      book(),
    );
    expect(subscription.ok && subscription.entries[0].legs).toEqual([
      { account: 'cotas', quantity: 1_000, amount: 6_870 },
      { account: 'caixa', amount: 6_870 },
    ]);
    const redemption = entriesFromBoleta(
      boleta({ kind: 'resgate', instrumentId: null, quantity: 1_000, unitPrice: 6.87, costs: 0 }),
      book(),
    );
    expect(redemption.ok && redemption.entries.map((e) => e.kind)).toEqual([
      'resgate',
      'liquidacao',
    ]);
  });

  it('quantidade, preço e datas inválidos são recusados com o motivo', () => {
    const result = entriesFromBoleta(
      boleta({
        quantity: 0,
        unitPrice: -1,
        costs: -1,
        settlementDate: '2026-09-20',
        instrumentId: null,
      }),
      book(),
    );
    expect(!result.ok && result.problems).toEqual([
      'A quantidade tem de ser positiva.',
      'O preço tem de ser positivo.',
      'Os custos não podem ser negativos.',
      'A liquidação não pode ser antes da operação.',
      'Escolha o ativo da operação.',
    ]);
  });
});
