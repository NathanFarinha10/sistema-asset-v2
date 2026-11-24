import { describe, expect, it } from 'vitest';

import { planLegacyBooks } from '../../utils/legacyBooks';

const codes = new Map([
  ['old-santua', '6.3'],
  ['old-senda', '6.2'],
]);

describe('carga dos books do sistema anterior', () => {
  it('troca o id do sistema anterior pelo código da planilha', () => {
    const plan = planLegacyBooks(
      [
        {
          name: 'Palme Book',
          notes: null,
          allocations: [
            { projectId: 'old-santua', stakePct: 100 },
            { projectId: 'old-senda', stakePct: 100 },
          ],
        },
      ],
      codes,
    );
    expect(plan.books).toEqual([
      {
        name: 'Palme Book',
        notes: null,
        allocations: [
          { code: '6.3', stakePct: 100 },
          { code: '6.2', stakePct: 100 },
        ],
      },
    ]);
    expect(plan.findings).toEqual([]);
  });

  it('book vazio é teste e não entra ("Novo book", criado em 30/10/2026)', () => {
    const plan = planLegacyBooks([{ name: 'Novo book', notes: null, allocations: [] }], codes);
    expect(plan.books).toEqual([]);
    expect(plan.skipped).toEqual(['Novo book']);
  });

  it('o empreendimento que sumiu não é ignorado em silêncio: pendência, e o book entra sem ele', () => {
    const plan = planLegacyBooks(
      [
        {
          name: 'B',
          notes: null,
          allocations: [
            { projectId: 'old-santua', stakePct: 50 },
            { projectId: 'fantasma', stakePct: 50 },
          ],
        },
      ],
      codes,
    );
    expect(plan.books[0].allocations).toEqual([{ code: '6.3', stakePct: 50 }]);
    expect(plan.findings).toHaveLength(1);
    expect(plan.findings[0].message).toContain('fantasma');
  });
});
