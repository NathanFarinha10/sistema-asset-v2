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

  it('o evento não vira movimentação: vai para os eventos de posição e para o resumo', () => {
    const { movements, events, summary } = resolveMovementDecisions({
      ...base,
      suggestions: [suggestion()],
      decisions: [
        { chave: 'inst-1', decisao: 'evento', evento: 'bonificacao', nota: 'Bonificação' },
      ],
    });
    expect(movements).toEqual([]);
    expect(events).toEqual([
      expect.objectContaining({
        kind: 'bonificacao',
        quantityBefore: 100,
        quantityAfter: 150,
        factor: null,
        amount: null,
        note: 'Bonificação',
      }),
    ]);
    expect(summary).toEqual([
      {
        key: 'inst-1',
        decision: 'evento',
        boletaId: null,
        registerBoleta: false,
        note: 'Bonificação',
        event: 'bonificacao',
        factor: null,
        amount: null,
      },
    ]);
  });

  describe('eventos de posição', () => {
    const sell = (overrides: Partial<MovementSuggestion> = {}) =>
      suggestion({ side: 'venda', previousQuantity: 100, quantity: 0, moved: 100, ...overrides });
    const run = (
      suggestions: MovementSuggestion[],
      decision: Parameters<typeof resolveMovementDecisions>[0]['decisions'][number],
    ) => resolveMovementDecisions({ ...base, suggestions, decisions: [decision] });

    it('exige escolher qual foi o evento', () => {
      expect(() => run([sell()], { chave: 'inst-1', decisao: 'evento' } as never)).toThrow(
        /Escolha qual foi o evento/,
      );
    });

    it('o vencimento guarda o valor recebido e não vira movimentação', () => {
      const { movements, events } = run([sell()], {
        chave: 'inst-1',
        decisao: 'evento',
        evento: 'vencimento',
        valor: 1050,
      });
      expect(movements).toEqual([]);
      expect(events[0]).toMatchObject({ kind: 'vencimento', amount: 1050, quantityAfter: 0 });
    });

    it('cada tipo respeita o sentido da quantidade: vencimento não aumenta, bonificação não reduz', () => {
      expect(() =>
        run([suggestion()], { chave: 'inst-1', decisao: 'evento', evento: 'vencimento' }),
      ).toThrow(/reduz a quantidade, mas o XML mostra aumento/);
      expect(() =>
        run([sell()], { chave: 'inst-1', decisao: 'evento', evento: 'bonificacao' }),
      ).toThrow(/aumenta a quantidade, mas o XML mostra redução/);
    });

    it('o grupamento exige o fator e o fator tem de bater com a quantidade lida', () => {
      const grouped = sell({ quantity: 10, moved: 90 });
      expect(() =>
        run([grouped], { chave: 'inst-1', decisao: 'evento', evento: 'grupamento' }),
      ).toThrow(/Informe o fator/);
      expect(() =>
        run([grouped], { chave: 'inst-1', decisao: 'evento', evento: 'grupamento', fator: 5 }),
      ).toThrow(/não bate com a quantidade lida/);
      const { events } = run([grouped], {
        chave: 'inst-1',
        decisao: 'evento',
        evento: 'grupamento',
        fator: 10,
      });
      expect(events[0]).toMatchObject({ kind: 'grupamento', factor: 10, quantityAfter: 10 });
    });

    it('o desdobramento multiplica a quantidade pelo fator', () => {
      const split = suggestion({ quantity: 300, moved: 200 });
      const { events } = run([split], {
        chave: 'inst-1',
        decisao: 'evento',
        evento: 'desdobramento',
        fator: 3,
      });
      expect(events[0]).toMatchObject({ kind: 'desdobramento', factor: 3 });
      expect(() =>
        run([split], { chave: 'inst-1', decisao: 'evento', evento: 'desdobramento', fator: 2 }),
      ).toThrow(/não bate/);
    });

    it('"outro evento" exige a explicação na nota e posição que já existia', () => {
      expect(() => run([sell()], { chave: 'inst-1', decisao: 'evento', evento: 'outro' })).toThrow(
        /Explique o evento/,
      );
      expect(() =>
        run([suggestion({ previousQuantity: 0, situation: 'nova', quantity: 10, moved: 10 })], {
          chave: 'inst-1',
          decisao: 'evento',
          evento: 'bonificacao',
        }),
      ).toThrow(/não estava na carteira anterior/);
    });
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
          { chave: 'inst-1', decisao: 'evento', evento: 'bonificacao' },
          { chave: 'inst-1', decisao: 'movimentacao' },
        ],
      }),
    ).toThrow(/mais de uma decisão/);
  });
});
