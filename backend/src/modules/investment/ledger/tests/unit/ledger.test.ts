import { describe, expect, it } from 'vitest';

import type { LedgerEntry } from '../../types/ledger.types';
import { openingBalanceFrom, type CutoffPortfolio } from '../../utils/openingBalance';
import { bookAt, validateEntry, valueBook } from '../../utils/positionEngine';
import { reconcileBook } from '../../utils/reconcile';

const AFTER = new Date('2026-12-31T00:00:00Z');

let seq = 0;
const entry = (over: Partial<LedgerEntry>): LedgerEntry => ({
  id: `e-${++seq}`,
  fundId: 'f-dama',
  classId: 'c-dama',
  kind: 'compra',
  tradeDate: '2026-09-25',
  settlementDate: null,
  description: '',
  legs: [],
  reversesId: null,
  recordedAt: new Date('2026-09-25T18:00:00Z'),
  recordedBy: 'u-1',
  source: 'boleta',
  reconstruction: false,
  ...over,
});

/** A carteira da memória do DAMA em 24/09/2026, encurtada: dois FIIs, caixa e a pagar. */
const cutoff: CutoffPortfolio = {
  positionDate: '2026-09-24',
  source: 'memoria_de_calculo',
  netAssets: 6_089_592 + 991_420.4 + 1_000 - 301_965.08,
  quotaCount: 5_537_031,
  receivables: 0,
  payables: 301_965.08,
  lines: [
    {
      lineOrder: 1,
      block: 'acoes',
      description: 'ARRI11',
      instrumentId: 'i-arri',
      quantity: 1_268_665,
      marketValue: 6_089_592,
      exposure: 'propria',
    },
    {
      lineOrder: 2,
      block: 'acoes',
      description: 'RECD11',
      instrumentId: 'i-recd',
      quantity: 181_912,
      marketValue: 991_420.4,
      exposure: 'propria',
    },
    {
      lineOrder: 3,
      block: 'caixa',
      description: 'Caixa',
      instrumentId: null,
      quantity: null,
      marketValue: 1_000,
      exposure: 'propria',
    },
  ],
};

const opening = () => {
  const result = openingBalanceFrom(cutoff);
  if (!result.ok) throw new Error(result.problems.join('; '));
  return entry({
    kind: 'saldo_inicial',
    tradeDate: '2026-09-24',
    legs: result.legs,
    source: 'reconstrucao',
    reconstruction: true,
    // A reconstrução é sabida desde quando o sistema anterior a importou.
    recordedAt: new Date('2026-09-24T21:00:00Z'),
  });
};

describe('saldo inicial no dia de corte', () => {
  it('cada linha vira perna e o saldo reproduz o PL do corte', () => {
    const result = openingBalanceFrom(cutoff);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.legs.map((l) => l.account)).toEqual([
      'ativo',
      'ativo',
      'caixa',
      'a_pagar',
      'cotas',
    ]);
    expect(Math.abs(result.difference)).toBeLessThan(0.01);
  });

  it('linha sem instrumento bloqueia o corte: não se abre o livro com buraco', () => {
    const result = openingBalanceFrom({
      ...cutoff,
      lines: [
        ...cutoff.lines,
        {
          lineOrder: 4,
          block: 'cotas',
          description: 'BR0000000000',
          instrumentId: null,
          quantity: 40_986.8,
          marketValue: 0,
          exposure: 'propria',
        },
      ],
    });
    expect(result).toEqual({
      ok: false,
      problems: ['Linha 4 ("BR0000000000") sem instrumento no cadastro.'],
    });
  });

  it('saldo que não reproduz o PL é recusado', () => {
    const result = openingBalanceFrom({ ...cutoff, netAssets: cutoff.netAssets + 10 });
    expect(result.ok).toBe(false);
  });
});

describe('o livro num dia', () => {
  it('saldo inicial mais uma compra: a quantidade soma e o caixa sai', () => {
    const buy = entry({
      kind: 'compra',
      tradeDate: '2026-09-25',
      legs: [
        { account: 'ativo', instrumentId: 'i-recd', quantity: 1_000, amount: 5_450 },
        { account: 'caixa', amount: -5_450 },
      ],
    });
    const book = bookAt([opening(), buy], '2026-09-25', AFTER);
    expect(book.holdings.get('i-recd')?.quantity).toBe(182_912);
    expect(book.cash).toBe(-4_450);
    expect(book.quotas).toBe(5_537_031);
  });

  it('operação depois do dia não entra; e o que ainda não se sabia também não', () => {
    const later = entry({
      tradeDate: '2026-09-30',
      legs: [
        { account: 'ativo', instrumentId: 'i-arri', quantity: 10, amount: 50 },
        { account: 'caixa', amount: -50 },
      ],
      recordedAt: new Date('2026-10-01T12:00:00Z'),
    });
    expect(bookAt([opening(), later], '2026-09-29', AFTER).holdings.get('i-arri')?.quantity).toBe(
      1_268_665,
    );
    // Vigente em 30/09, como sabemos hoje: a compra está lá.
    expect(
      bookAt([opening(), later], '2026-09-30', new Date('2026-11-04T12:00:00Z')).holdings.get(
        'i-arri',
      )?.quantity,
    ).toBe(1_268_675);
    // Como sabíamos em 30/09, antes de registrar a compra (01/10): ela ainda não existia.
    expect(
      bookAt([later], '2026-09-30', new Date('2026-09-30T23:00:00Z')).holdings.get('i-arri'),
    ).toBeUndefined();
  });

  it('estorno anula o original na data dele, a partir de quando foi registrado', () => {
    const wrong = entry({
      id: 'compra-errada',
      legs: [
        { account: 'ativo', instrumentId: 'i-recd', quantity: 10_000, amount: 54_500 },
        { account: 'caixa', amount: -54_500 },
      ],
      recordedAt: new Date('2026-09-25T18:00:00Z'),
    });
    const reversal = entry({
      kind: 'estorno',
      reversesId: 'compra-errada',
      legs: [],
      recordedAt: new Date('2026-09-26T10:00:00Z'),
    });
    const all = [opening(), wrong, reversal];
    expect(bookAt(all, '2026-09-25', AFTER).holdings.get('i-recd')?.quantity).toBe(181_912);
    // Como sabíamos antes do estorno, a compra errada estava lá.
    expect(
      bookAt(all, '2026-09-25', new Date('2026-09-25T20:00:00Z')).holdings.get('i-recd')?.quantity,
    ).toBe(191_912);
  });

  it('vender tudo tira o ativo do livro', () => {
    const sellAll = entry({
      kind: 'venda',
      legs: [
        { account: 'ativo', instrumentId: 'i-recd', quantity: -181_912, amount: -991_420.4 },
        { account: 'caixa', amount: 990_000 },
      ],
    });
    expect(bookAt([opening(), sellAll], '2026-09-25', AFTER).holdings.has('i-recd')).toBe(false);
  });
});

describe('forma dos lançamentos', () => {
  it('compra pede ativo positivo e caixa; venda, ativo negativo; estorno, o original', () => {
    expect(
      validateEntry({ kind: 'compra', reversesId: null, legs: [{ account: 'caixa', amount: -1 }] }),
    ).toContain('A compra tem uma perna de ativo com quantidade positiva.');
    expect(
      validateEntry({
        kind: 'venda',
        reversesId: null,
        legs: [
          { account: 'ativo', instrumentId: 'i', quantity: 5, amount: 1 },
          { account: 'caixa', amount: 1 },
        ],
      }),
    ).toContain('A venda tem uma perna de ativo com quantidade negativa.');
    expect(validateEntry({ kind: 'estorno', reversesId: null, legs: [] })).toEqual([
      'O estorno precisa dizer qual lançamento anula.',
    ]);
    expect(
      validateEntry({
        kind: 'aplicacao',
        reversesId: null,
        legs: [
          { account: 'cotas', quantity: 100, amount: 690 },
          { account: 'caixa', amount: 690 },
        ],
      }),
    ).toEqual([]);
  });
});

describe('valor e cota gerencial', () => {
  it('a cota sai do PL ÷ cotas com o preço de cada ativo e a fonte', () => {
    const book = bookAt([opening()], '2026-09-24', AFTER);
    const valuation = valueBook(
      book,
      new Map([
        ['i-arri', { price: 4.8, source: 'b3', date: '2026-09-24' }],
        ['i-recd', { price: 5.45, source: 'b3', date: '2026-09-24' }],
      ]),
    );
    expect(valuation.assets).toBeCloseTo(1_268_665 * 4.8 + 181_912 * 5.45, 2);
    expect(valuation.netAssets).toBeCloseTo(valuation.assets + 1_000 - 301_965.08, 2);
    expect(valuation.quotaValue).toBeCloseTo(valuation.netAssets / 5_537_031, 10);
  });

  it('falta de preço não vira zero: a linha fica sem valor e a cota não sai', () => {
    const valuation = valueBook(
      bookAt([opening()], '2026-09-24', AFTER),
      new Map([['i-arri', { price: 4.8, source: 'b3', date: '2026-09-24' }]]),
    );
    expect(valuation.missingPrices).toEqual(['i-recd']);
    expect(valuation.quotaValue).toBeNull();
  });
});

describe('reconciliação do livro com o administrador', () => {
  const admin = {
    positionDate: '2026-09-24',
    netAssets: 0,
    quotaValue: 0,
    quotaCount: 5_537_031,
    lines: [
      { instrumentId: 'i-arri', block: 'acoes', quantity: 1_268_665, description: 'ARRI11' },
      { instrumentId: 'i-recd', block: 'acoes', quantity: 181_912, description: 'RECD11' },
      { instrumentId: null, block: 'caixa', quantity: null, description: 'Caixa' },
    ],
  };

  it('livro e administrador iguais: o dia pode ganhar o selo de oficial', () => {
    expect(reconcileBook(bookAt([opening()], '2026-09-24', AFTER), admin)).toMatchObject({
      matches: true,
      breaks: [],
    });
  });

  it('o que o administrador tem e o livro não conhece é quebra, nunca operação deduzida', () => {
    const result = reconcileBook(bookAt([opening()], '2026-09-24', AFTER), {
      ...admin,
      lines: [
        { instrumentId: 'i-arri', block: 'acoes', quantity: 1_268_665, description: 'ARRI11' },
        { instrumentId: 'i-recd', block: 'acoes', quantity: 222_652, description: 'RECD11' },
        { instrumentId: 'i-trxy', block: 'acoes', quantity: 63_584, description: 'TRXY11' },
      ],
    });
    expect(result.matches).toBe(false);
    expect(result.breaks.map((b) => [b.kind, b.description, b.difference])).toEqual([
      ['quantidade_divergente', 'RECD11', 40_740],
      ['ativo_so_no_administrador', 'TRXY11', 63_584],
    ]);
  });

  it('lotes do mesmo papel no administrador somam antes de comparar', () => {
    const result = reconcileBook(bookAt([opening()], '2026-09-24', AFTER), {
      ...admin,
      lines: [
        { instrumentId: 'i-arri', block: 'acoes', quantity: 1_000_000, description: 'ARRI11' },
        { instrumentId: 'i-arri', block: 'acoes', quantity: 268_665, description: 'ARRI11' },
        { instrumentId: 'i-recd', block: 'acoes', quantity: 181_912, description: 'RECD11' },
      ],
    });
    expect(result.matches).toBe(true);
  });
});
