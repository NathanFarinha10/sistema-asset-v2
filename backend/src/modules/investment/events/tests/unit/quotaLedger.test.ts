import { describe, expect, it } from 'vitest';

import type { EventDraft } from '@shared/domain/quotaEvents';

import { planQuotaLedgerEntry, postsToLedger } from '../../utils/quotaLedger';

const CUTOFF = '2026-09-24';
const payment = (over: Partial<EventDraft> = {}): EventDraft => ({
  date: '2026-10-30',
  kind: 'rendimento',
  amount: 311_461.94,
  perQuota: 0.05625071,
  factor: null,
  ...over,
});

describe('postsToLedger', () => {
  it('só lança com livro aberto e depois do corte', () => {
    expect(postsToLedger(null, '2026-10-30')).toBe(false);
    expect(postsToLedger(CUTOFF, '2026-09-24')).toBe(false);
    expect(postsToLedger(CUTOFF, '2026-09-23')).toBe(false);
    expect(postsToLedger(CUTOFF, '2026-09-25')).toBe(true);
  });
});

describe('planQuotaLedgerEntry — pagamento', () => {
  it('rendimento depois do corte tira o valor pago do caixa, sem mexer nas cotas', () => {
    const plan = planQuotaLedgerEntry(payment(), CUTOFF, null);
    expect(plan.ok).toBe(true);
    if (!plan.ok || !plan.entry) throw new Error('esperava lançamento');
    expect(plan.entry.kind).toBe('evento');
    expect(plan.entry.tradeDate).toBe('2026-10-30');
    expect(plan.entry.legs).toEqual([
      { account: 'caixa', amount: -311_461.94, note: 'Valor pago aos cotistas.' },
    ]);
    expect(plan.entry.description).toContain('Rendimento distribuído');
  });

  it('amortização também sai do caixa', () => {
    const plan = planQuotaLedgerEntry(payment({ kind: 'amortizacao', amount: 1000 }), CUTOFF, null);
    if (!plan.ok || !plan.entry) throw new Error('esperava lançamento');
    expect(plan.entry.legs[0]).toMatchObject({ account: 'caixa', amount: -1000 });
  });

  it('evento até o corte ou em classe sem livro não lança nada', () => {
    expect(planQuotaLedgerEntry(payment({ date: '2026-06-30' }), CUTOFF, null)).toEqual({
      ok: true,
      entry: null,
    });
    expect(planQuotaLedgerEntry(payment(), null, null)).toEqual({ ok: true, entry: null });
  });

  it('recusa o evento do livro sem valor total', () => {
    const plan = planQuotaLedgerEntry(payment({ amount: null }), CUTOFF, null);
    expect(plan).toMatchObject({ ok: false, code: 'VALOR_TOTAL_OBRIGATORIO' });
  });

  it('sem livro, a falta do valor total não atrapalha', () => {
    expect(planQuotaLedgerEntry(payment({ amount: null }), null, null)).toEqual({
      ok: true,
      entry: null,
    });
  });
});

describe('planQuotaLedgerEntry — grupamento', () => {
  const group = (factor: number | null): EventDraft => ({
    date: '2026-10-30',
    kind: 'grupamento',
    amount: null,
    perQuota: null,
    factor,
  });

  it('20 cotas viram uma: o livro perde 95% das cotas e o patrimônio não muda', () => {
    const plan = planQuotaLedgerEntry(group(20), CUTOFF, 1000);
    if (!plan.ok || !plan.entry) throw new Error('esperava lançamento');
    expect(plan.entry.legs).toHaveLength(1);
    expect(plan.entry.legs[0]).toMatchObject({ account: 'cotas', quantity: -950, amount: 0 });
  });

  it('desdobramento 1:4 (fator 0,25) quadruplica as cotas', () => {
    const plan = planQuotaLedgerEntry(group(0.25), CUTOFF, 1000);
    if (!plan.ok || !plan.entry) throw new Error('esperava lançamento');
    expect(plan.entry.legs[0].quantity).toBe(3000);
  });

  it('recusa quando o livro não tem cotas no dia', () => {
    expect(planQuotaLedgerEntry(group(20), CUTOFF, null)).toMatchObject({
      ok: false,
      code: 'SEM_COTAS_NO_LIVRO',
    });
    expect(planQuotaLedgerEntry(group(20), CUTOFF, 0)).toMatchObject({
      ok: false,
      code: 'SEM_COTAS_NO_LIVRO',
    });
  });

  it('recusa fator inválido', () => {
    expect(planQuotaLedgerEntry(group(1), CUTOFF, 1000)).toMatchObject({
      ok: false,
      code: 'FATOR_INVALIDO',
    });
    expect(planQuotaLedgerEntry(group(null), CUTOFF, 1000)).toMatchObject({
      ok: false,
      code: 'FATOR_INVALIDO',
    });
  });

  it('antes do corte não lança, mesmo sem cotas', () => {
    expect(planQuotaLedgerEntry({ ...group(20), date: '2026-01-10' }, CUTOFF, null)).toEqual({
      ok: true,
      entry: null,
    });
  });
});
