import { describe, expect, it } from 'vitest';

import { boardSummary, boletaAmounts, linkState, settlementState } from '../../utils/boletaBoard';
import { boardQuerySchema } from '../../schemas/boletaBoardSchemas';

describe('liquidação da boleta', () => {
  it('liquidada quando a data chegou; a liquidar quando ainda vem', () => {
    expect(settlementState('2026-12-10', '2026-12-12')).toBe('liquidada');
    expect(settlementState('2026-12-12', '2026-12-12')).toBe('liquidada');
    expect(settlementState('2026-12-14', '2026-12-12')).toBe('a_liquidar');
  });
});

describe('vínculo com a esteira', () => {
  it('compra ou venda sem operação é o que o controle aponta', () => {
    expect(linkState({ cancelled: false, operationId: null })).toBe('sem_operacao');
  });

  it('a boleta ligada na conferência está explicada', () => {
    expect(linkState({ cancelled: false, operationId: 'op-1' })).toBe('ligada');
  });

  it('a cancelada não é alertada, mesmo sem operação', () => {
    expect(linkState({ cancelled: true, operationId: null })).toBe('cancelada');
  });

  it('a cancelada continua cancelada mesmo se ficou ligada a uma operação', () => {
    expect(linkState({ cancelled: true, operationId: 'op-1' })).toBe('cancelada');
  });
});

describe('quantidade e valor da boleta', () => {
  it('compra: o líquido soma os custos ao bruto', () => {
    expect(boletaAmounts({ kind: 'compra', quantity: 100, unitPrice: 5.4, costs: 3 })).toEqual({
      quantity: 100,
      grossAmount: 540,
      netAmount: 543,
    });
  });

  it('venda: o líquido desconta os custos do bruto', () => {
    expect(boletaAmounts({ kind: 'venda', quantity: 40, unitPrice: 6.5, costs: 2 })).toEqual({
      quantity: 40,
      grossAmount: 260,
      netAmount: 258,
    });
  });

  it('sem custos, bruto e líquido são iguais', () => {
    const amounts = boletaAmounts({ kind: 'compra', quantity: 10, unitPrice: 100, costs: 0 });
    expect(amounts.netAmount).toBe(amounts.grossAmount);
  });

  it('arredonda o valor a centavos', () => {
    const amounts = boletaAmounts({ kind: 'compra', quantity: 333, unitPrice: 0.123456, costs: 0 });
    expect(amounts.grossAmount).toBe(41.11);
  });
});

describe('resumo do quadro', () => {
  it('conta as vigentes; as canceladas ficam à parte e não pesam nos alertas', () => {
    const summary = boardSummary([
      { link: 'ligada', settlement: 'liquidada' },
      { link: 'sem_operacao', settlement: 'a_liquidar' },
      { link: 'sem_operacao', settlement: 'a_liquidar' },
      { link: 'cancelada', settlement: 'a_liquidar' },
    ]);
    expect(summary).toEqual({ total: 3, withoutOperation: 2, toSettle: 2, cancelled: 1 });
  });
});

describe('filtro do quadro', () => {
  it('aceita o período e o vínculo', () => {
    expect(boardQuerySchema.safeParse({ de: '2026-12-01', ate: '2026-12-12' }).success).toBe(true);
    expect(boardQuerySchema.safeParse({ vinculo: 'sem_operacao' }).success).toBe(true);
    expect(boardQuerySchema.safeParse({ vinculo: 'cancelada' }).success).toBe(true);
  });

  it('recusa data que não existe, período invertido e vínculo desconhecido', () => {
    expect(boardQuerySchema.safeParse({ de: '2026-13-01' }).success).toBe(false);
    expect(boardQuerySchema.safeParse({ ate: '2026-02-30' }).success).toBe(false);
    expect(boardQuerySchema.safeParse({ de: '2026-12-12', ate: '2026-12-01' }).success).toBe(false);
    expect(boardQuerySchema.safeParse({ vinculo: 'qualquer' }).success).toBe(false);
    expect(boardQuerySchema.safeParse({ vinculo: 'estornada' }).success).toBe(false);
  });
});
