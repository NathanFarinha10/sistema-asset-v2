import { describe, expect, it } from 'vitest';

import { applyCorrections, type CreditFactFields } from '../../utils/effectiveFact';

const fact: CreditFactFields = {
  balance: 1000,
  collateralValue: 2000,
  overdueAmount: null,
  daysPastDue: 10,
  paidInstallments: 3,
  totalInstallments: 12,
  rate: 14.5,
  indexer: 'IPCA',
  duration: 3,
  maturity: '2030-01-01',
  debtorName: 'DEVEDOR 01',
  vehicle: 'FIDC A',
};

describe('o valor que vale de uma CCI', () => {
  it('sem correção, vale o que a servicer disse', () => {
    const result = applyCorrections(fact, []);
    expect(result.values).toEqual(fact);
    expect(result.correctedFields).toEqual([]);
  });

  it('a correção do analista vale sobre a servicer, só no campo corrigido', () => {
    const result = applyCorrections(fact, [{ field: 'daysPastDue', value: 1495 }]);
    expect(result.values.daysPastDue).toBe(1495);
    expect(result.values.balance).toBe(1000);
    expect(result.correctedFields).toEqual(['daysPastDue']);
  });

  it('corrige também o veículo, que é texto', () => {
    const result = applyCorrections(fact, [{ field: 'vehicle', value: 'FIDC B' }]);
    expect(result.values.vehicle).toBe('FIDC B');
  });

  it('a última correção do mesmo campo vale, e o campo aparece uma vez só', () => {
    const result = applyCorrections(fact, [
      { field: 'balance', value: 1100 },
      { field: 'balance', value: 1200 },
    ]);
    expect(result.values.balance).toBe(1200);
    expect(result.correctedFields).toEqual(['balance']);
  });

  it('não altera o fato original (corrigir não apaga)', () => {
    applyCorrections(fact, [{ field: 'balance', value: 1 }]);
    expect(fact.balance).toBe(1000);
  });
});
