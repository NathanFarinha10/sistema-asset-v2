import { describe, expect, it } from 'vitest';

import { latestPositionIdsAt } from '../../utils/latestPositions';

// Da mais nova para a mais antiga, como o repositório entrega.
const positions = [
  { id: 'a3', classId: 'A', date: '2026-03-10' },
  { id: 'b2', classId: 'B', date: '2026-02-05' },
  { id: 'a2', classId: 'A', date: '2026-02-20' },
  { id: 'a1', classId: 'A', date: '2026-01-20' },
  { id: 'a1b', classId: 'A', date: '2026-01-20' },
];

describe('carteira vigente por classe numa data', () => {
  it('é a mais recente de cada classe em ou antes da data', () => {
    expect(latestPositionIdsAt(positions, '2026-02-28').sort()).toEqual(['a2', 'b2']);
    expect(latestPositionIdsAt(positions, '2026-03-31').sort()).toEqual(['a3', 'b2']);
  });

  it('antes da primeira carteira não há nenhuma', () => {
    expect(latestPositionIdsAt(positions, '2025-12-31')).toEqual([]);
  });

  it('no mesmo dia e classe, vale a primeira da lista', () => {
    expect(latestPositionIdsAt(positions, '2026-01-31')).toEqual(['a1']);
  });
});
