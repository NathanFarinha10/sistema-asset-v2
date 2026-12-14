import { describe, expect, it } from 'vitest';

import { mergeEventEdit } from '../../utils/quotaEventEdit';

const rendimento = {
  date: '2026-03-10',
  kind: 'rendimento' as const,
  amount: 1000,
  perQuota: 0.1,
  factor: null,
};

describe('mergeEventEdit', () => {
  it('campo ausente não muda', () => {
    expect(mergeEventEdit(rendimento, {})).toEqual(rendimento);
  });

  it('muda só a data e mantém os valores', () => {
    expect(mergeEventEdit(rendimento, { date: '2026-03-11' })).toEqual({
      ...rendimento,
      date: '2026-03-11',
    });
  });

  it('informar o valor por cota descarta o total antigo, para ser recalculado', () => {
    const merged = mergeEventEdit(rendimento, { perQuota: 0.2 });
    expect(merged.perQuota).toBe(0.2);
    expect(merged.amount).toBeNull();
  });

  it('informar o total descarta o valor por cota antigo', () => {
    const merged = mergeEventEdit(rendimento, { amount: 500 });
    expect(merged.amount).toBe(500);
    expect(merged.perQuota).toBeNull();
  });

  it('grupamento só leva data e fator', () => {
    const split = {
      date: '2026-03-10',
      kind: 'grupamento' as const,
      amount: null,
      perQuota: null,
      factor: 20,
    };
    expect(mergeEventEdit(split, { factor: 10, amount: 5 })).toEqual({
      date: '2026-03-10',
      kind: 'grupamento',
      amount: null,
      perQuota: null,
      factor: 10,
    });
  });
});
