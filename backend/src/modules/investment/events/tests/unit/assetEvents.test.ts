import { describe, expect, it } from 'vitest';

import {
  checkAssetDraft,
  entriesForHolding,
  type AssetEventDraft,
  type Holding,
} from '../../utils/assetEvents';

const holding: Holding = { classId: 'c1', fundId: 'f1', quantity: 1000, cost: 98_000 };
const draft = (over: Partial<AssetEventDraft> = {}): AssetEventDraft => ({
  instrumentId: 'i1',
  kind: 'rendimento',
  recordDate: '2026-10-30',
  paymentDate: '2026-11-13',
  perUnit: 0.85,
  ...over,
});

/** A soma das pernas de uma conta em todos os lançamentos. */
const sum = (entries: ReturnType<typeof entriesForHolding>['entries'], account: string) =>
  entries
    .flatMap((e) => e.legs)
    .filter((l) => l.account === account)
    .reduce((t, l) => t + l.amount, 0);

describe('entriesForHolding', () => {
  it('rendimento: a receber na data ex e caixa no pagamento, sem mexer no ativo', () => {
    const result = entriesForHolding(draft(), holding, '2026-11-03', 'FII X');
    expect(result.amount).toBe(850);
    expect(result.entries).toHaveLength(2);
    const [accrual, payment] = result.entries;
    expect(accrual.kind).toBe('evento');
    expect(accrual.tradeDate).toBe('2026-11-03');
    expect(accrual.legs).toEqual([{ account: 'a_receber', amount: 850 }]);
    expect(payment.kind).toBe('liquidacao');
    expect(payment.tradeDate).toBe('2026-11-13');
    expect(sum(result.entries, 'a_receber')).toBe(0);
    expect(sum(result.entries, 'caixa')).toBe(850);
    expect(sum(result.entries, 'ativo')).toBe(0);
  });

  it('pagamento até a data ex vira um lançamento só, direto no caixa', () => {
    const result = entriesForHolding(
      draft({ kind: 'juros', paymentDate: '2026-10-30' }),
      holding,
      '2026-11-03',
      'Debênture Y',
    );
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].tradeDate).toBe('2026-10-30');
    expect(result.entries[0].legs).toEqual([{ account: 'caixa', amount: 850 }]);
  });

  it('amortização: o custo cai pelo principal devolvido, a quantidade não muda', () => {
    const result = entriesForHolding(
      draft({ kind: 'amortizacao', perUnit: 10 }),
      holding,
      '2026-11-03',
      'CRI Z',
    );
    const asset = result.entries[0].legs.find((l) => l.account === 'ativo');
    expect(asset).toMatchObject({ instrumentId: 'i1', quantity: 0, amount: -10_000 });
    expect(sum(result.entries, 'caixa')).toBe(10_000);
  });

  it('amortização maior que o custo baixa só o custo que o livro tem', () => {
    const result = entriesForHolding(
      draft({ kind: 'amortizacao', perUnit: 120 }),
      holding,
      '2026-11-03',
      'CRI Z',
    );
    const asset = result.entries[0].legs.find((l) => l.account === 'ativo');
    expect(asset?.amount).toBe(-98_000);
    expect(sum(result.entries, 'caixa')).toBe(120_000);
  });

  it('vencimento: a posição sai no dia do vencimento, pela quantidade e pelo custo', () => {
    const result = entriesForHolding(
      draft({
        kind: 'vencimento',
        recordDate: '2026-11-02',
        paymentDate: '2026-11-03',
        perUnit: 101.5,
      }),
      holding,
      '2026-11-03',
      'LF W',
    );
    expect(result.amount).toBe(101_500);
    const [maturity, payment] = result.entries;
    expect(maturity.tradeDate).toBe('2026-11-02');
    expect(maturity.legs).toEqual([
      expect.objectContaining({ account: 'ativo', quantity: -1000, amount: -98_000 }),
      { account: 'a_receber', amount: 101_500 },
    ]);
    expect(payment.tradeDate).toBe('2026-11-03');
  });

  it('vencimento pago no próprio dia vai direto ao caixa', () => {
    const result = entriesForHolding(
      draft({
        kind: 'vencimento',
        recordDate: '2026-11-02',
        paymentDate: '2026-11-02',
        perUnit: 100,
      }),
      holding,
      '2026-11-03',
      'LF W',
    );
    expect(result.entries).toHaveLength(1);
    expect(sum(result.entries, 'caixa')).toBe(100_000);
  });

  it('livro sem o ativo na data com não recebe nada', () => {
    const result = entriesForHolding(draft(), { ...holding, quantity: 0 }, '2026-11-03', 'FII X');
    expect(result).toEqual({ amount: 0, entries: [] });
  });

  it('arredonda o valor a centavos', () => {
    const result = entriesForHolding(
      draft({ perUnit: 0.123456 }),
      { ...holding, quantity: 333 },
      '2026-11-03',
      'FII X',
    );
    expect(result.amount).toBe(41.11);
  });
});

describe('checkAssetDraft', () => {
  const today = '2026-11-15';

  it('aceita o evento válido', () => {
    expect(checkAssetDraft(draft(), [], today)).toEqual({ ok: true });
  });

  it('recusa valor não positivo', () => {
    expect(checkAssetDraft(draft({ perUnit: 0 }), [], today)).toMatchObject({
      ok: false,
      code: 'VALOR_INVALIDO',
    });
  });

  it('recusa data com futura', () => {
    expect(checkAssetDraft(draft({ recordDate: '2026-11-20' }), [], today)).toMatchObject({
      ok: false,
      code: 'DATA_COM_FUTURA',
    });
  });

  it('recusa pagamento antes da data com', () => {
    expect(checkAssetDraft(draft({ paymentDate: '2026-10-29' }), [], today)).toMatchObject({
      ok: false,
      code: 'PAGAMENTO_ANTES_DA_DATA_COM',
    });
  });

  it('recusa o mesmo tipo na mesma data com, mas não o anulado', () => {
    const existing = [{ kind: 'rendimento', recordDate: '2026-10-30', annulledAt: null }];
    expect(checkAssetDraft(draft(), existing, today)).toMatchObject({ code: 'EVENTO_REPETIDO' });
    expect(checkAssetDraft(draft(), [{ ...existing[0], annulledAt: new Date() }], today)).toEqual({
      ok: true,
    });
  });

  it('recusa evento depois do vencimento e um segundo vencimento', () => {
    const existing = [{ kind: 'vencimento', recordDate: '2026-10-15', annulledAt: null }];
    expect(checkAssetDraft(draft(), existing, today)).toMatchObject({ code: 'ATIVO_VENCIDO' });
    expect(
      checkAssetDraft(draft({ kind: 'vencimento', recordDate: '2026-10-16' }), existing, today),
    ).toMatchObject({ code: 'VENCIMENTO_REPETIDO' });
  });
});
