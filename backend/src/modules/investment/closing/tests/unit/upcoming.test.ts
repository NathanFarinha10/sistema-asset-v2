import { describe, expect, it } from 'vitest';

import { groupMaturities } from '../../utils/upcoming';

describe('groupMaturities', () => {
  it('junta o mesmo ativo e data, somando o valor e listando os fundos uma vez', () => {
    const groups = groupMaturities([
      { fundId: 'f1', instrumentId: 'a', description: 'CRI A', date: '2026-12-01', value: 100 },
      { fundId: 'f1', instrumentId: 'a', description: 'CRI A', date: '2026-12-01', value: 50 },
      { fundId: 'f2', instrumentId: 'a', description: 'CRI A', date: '2026-12-01', value: 25 },
      { fundId: 'f2', instrumentId: null, description: 'LTN', date: '2026-11-20', value: 10 },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ description: 'LTN', date: '2026-11-20' });
    expect(groups[1]).toMatchObject({ value: 175, fundIds: ['f1', 'f2'] });
  });
});
