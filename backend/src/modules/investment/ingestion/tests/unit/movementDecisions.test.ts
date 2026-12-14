import { describe, expect, it } from 'vitest';

import { resolveMovementDecisions } from '../../utils/movementDecisions';
import type { MovementSuggestion } from '../../utils/movementSuggestions';

const suggestion = (overrides: Partial<MovementSuggestion> = {}): MovementSuggestion => ({
  key: 'inst-1',
  name: 'PETR4',
  block: 'acoes',
  instrumentId: 'inst-1',
  situation: 'quantidade',
  side: 'compra',
  previousQuantity: 100,
  quantity: 150,
  moved: 50,
  price: 10,
  estimatedValue: 500,
  ...overrides,
});

const base = {
  boletas: [{ id: 'b1', kind: 'compra', instrumentId: 'inst-1', unitPrice: 9.9 }] as Array<{
    id: string;
    kind: 'compra' | 'venda';
    instrumentId: string;
    unitPrice: number;
  }>,
  previousPositionId: 'anterior',
  dateLabel: '18/11/2026',
};

describe('resolveMovementDecisions', () => {
  it('exige uma decisão para cada sugestão', () => {
    expect(() =>
      resolveMovementDecisions({ ...base, suggestions: [suggestion()], decisions: [] }),
    ).toThrow(/Decida a movimentação sugerida de "PETR4"/);
  });

  it('o ajuste não vira movimentação, mas fica no resumo', () => {
    const { movements, summary } = resolveMovementDecisions({
      ...base,
      suggestions: [suggestion()],
      decisions: [{ chave: 'inst-1', decisao: 'ajuste', nota: 'Bonificação' }],
    });
    expect(movements).toEqual([]);
    expect(summary).toEqual([
      {
        key: 'inst-1',
        decision: 'ajuste',
        boletaId: null,
        registerBoleta: false,
        note: 'Bonificação',
      },
    ]);
  });

  it('a movimentação confirmada cumpre a boleta escolhida e usa o preço dela', () => {
    const { movements } = resolveMovementDecisions({
      ...base,
      suggestions: [suggestion()],
      decisions: [{ chave: 'inst-1', decisao: 'movimentacao', boleta_id: 'b1' }],
    });
    expect(movements).toEqual([
      expect.objectContaining({
        kind: 'compra',
        quantity: 50,
        unitPrice: 9.9,
        amount: 495,
        boletaId: 'b1',
        newBoleta: null,
        previousPositionId: 'anterior',
      }),
    ]);
  });

  it('recusa a boleta de outro ativo, de outro sentido ou já usada', () => {
    const run = (boletas: (typeof base)['boletas'], second = false) =>
      resolveMovementDecisions({
        ...base,
        boletas,
        suggestions: second
          ? [suggestion(), suggestion({ key: 'inst-2', instrumentId: 'inst-1' })]
          : [suggestion()],
        decisions: [
          { chave: 'inst-1', decisao: 'movimentacao', boleta_id: 'b1' },
          ...(second
            ? [{ chave: 'inst-2', decisao: 'movimentacao' as const, boleta_id: 'b1' }]
            : []),
        ],
      });
    expect(() => run([{ id: 'b1', kind: 'venda', instrumentId: 'inst-1', unitPrice: 1 }])).toThrow(
      /não corresponde/,
    );
    expect(() => run([{ id: 'b1', kind: 'compra', instrumentId: 'inst-9', unitPrice: 1 }])).toThrow(
      /não corresponde/,
    );
    expect(() => run(base.boletas, true)).toThrow(/não corresponde/);
  });

  it('registra a boleta que faltava, com o preço informado ou o do dia', () => {
    const { movements } = resolveMovementDecisions({
      ...base,
      suggestions: [suggestion()],
      decisions: [
        { chave: 'inst-1', decisao: 'movimentacao', registrar_boleta: true, preco: 10.5 },
      ],
    });
    expect(movements[0]).toMatchObject({
      boletaId: null,
      unitPrice: 10.5,
      amount: 525,
      newBoleta: {
        unitPrice: 10.5,
        description: expect.stringContaining('18/11/2026'),
      },
    });
  });

  it('não registra boleta de ativo sem identificação nem sem preço', () => {
    const decisions = [
      { chave: 'inst-1', decisao: 'movimentacao' as const, registrar_boleta: true },
    ];
    expect(() =>
      resolveMovementDecisions({
        ...base,
        suggestions: [suggestion({ instrumentId: null })],
        decisions,
      }),
    ).toThrow(/não está identificado/);
    expect(() =>
      resolveMovementDecisions({
        ...base,
        suggestions: [suggestion({ price: null, estimatedValue: null })],
        decisions,
      }),
    ).toThrow(/Informe o preço/);
  });

  it('a movimentação sem boleta e sem registro entra só no histórico', () => {
    const { movements } = resolveMovementDecisions({
      ...base,
      suggestions: [suggestion({ instrumentId: null })],
      decisions: [{ chave: 'inst-1', decisao: 'movimentacao' }],
    });
    expect(movements[0]).toMatchObject({ instrumentId: null, boletaId: null, newBoleta: null });
  });

  it('recusa duas decisões para a mesma movimentação', () => {
    expect(() =>
      resolveMovementDecisions({
        ...base,
        suggestions: [suggestion()],
        decisions: [
          { chave: 'inst-1', decisao: 'ajuste' },
          { chave: 'inst-1', decisao: 'movimentacao' },
        ],
      }),
    ).toThrow(/mais de uma decisão/);
  });
});
