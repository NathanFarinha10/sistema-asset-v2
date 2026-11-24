import { describe, expect, it } from 'vitest';

import { checkBook } from '../../utils/bookRules';

const WITH_FLOW = new Set(['a', 'b', 'c']);

describe('regras do book', () => {
  it('aceita um cenário de alocação (Palme Book: quatro projetos a 100%)', () => {
    const result = checkBook(
      {
        name: ' Palme Book ',
        allocations: [
          { instrumentId: 'a', stakePct: 100 },
          { instrumentId: 'b', stakePct: 100 },
          { instrumentId: 'c', stakePct: 50.12345 },
        ],
      },
      WITH_FLOW,
    );
    expect(result).toMatchObject({ ok: true, name: 'Palme Book', notes: null });
    if (result.ok) expect(result.allocations[2].stakePct).toBe(50.1235);
  });

  it('book vazio é válido: um cenário ainda sem projetos', () => {
    expect(checkBook({ name: 'Novo book', allocations: [] }, WITH_FLOW)).toMatchObject({
      ok: true,
    });
  });

  it('recusa nome vazio ou longo', () => {
    expect(checkBook({ name: '  ', allocations: [] }, WITH_FLOW)).toMatchObject({
      code: 'NOME_DO_BOOK_VAZIO',
    });
    expect(checkBook({ name: 'x'.repeat(121), allocations: [] }, WITH_FLOW)).toMatchObject({
      code: 'NOME_DO_BOOK_LONGO',
    });
  });

  it('a fatia vai de 0 (exclusivo) a 100', () => {
    for (const stakePct of [0, -10, 100.5, Number.NaN]) {
      expect(
        checkBook({ name: 'B', allocations: [{ instrumentId: 'a', stakePct }] }, WITH_FLOW),
      ).toMatchObject({ ok: false, code: 'FATIA_INVALIDA' });
    }
  });

  it('o mesmo empreendimento não aparece duas vezes', () => {
    expect(
      checkBook(
        {
          name: 'B',
          allocations: [
            { instrumentId: 'a', stakePct: 50 },
            { instrumentId: 'a', stakePct: 50 },
          ],
        },
        WITH_FLOW,
      ),
    ).toMatchObject({ ok: false, code: 'EMPREENDIMENTO_REPETIDO' });
  });

  it('o empreendimento sem fluxo importado é recusado, e não ignorado em silêncio', () => {
    expect(
      checkBook({ name: 'B', allocations: [{ instrumentId: 'zzz', stakePct: 10 }] }, WITH_FLOW),
    ).toMatchObject({ ok: false, code: 'EMPREENDIMENTO_SEM_FLUXO' });
  });

  it('observação longa é recusada', () => {
    expect(
      checkBook({ name: 'B', notes: 'x'.repeat(1001), allocations: [] }, WITH_FLOW),
    ).toMatchObject({ ok: false, code: 'OBSERVACAO_LONGA' });
  });
});
