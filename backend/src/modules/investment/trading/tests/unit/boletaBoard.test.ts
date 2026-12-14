import { describe, expect, it } from 'vitest';

import {
  boardSummary,
  boletaAmounts,
  linkState,
  settlementState,
  type BoardLeg,
} from '../../utils/boletaBoard';
import { boardQuerySchema } from '../../schemas/boletaBoardSchemas';

describe('liquidação da boleta', () => {
  it('liquidada quando a data chegou; a liquidar quando ainda vem', () => {
    expect(settlementState('2026-12-10', '2026-12-12')).toBe('liquidada');
    expect(settlementState('2026-12-12', '2026-12-12')).toBe('liquidada');
    expect(settlementState('2026-12-14', '2026-12-12')).toBe('a_liquidar');
  });
});

describe('vínculo com a esteira', () => {
  const base = { reversed: false, operationId: null };

  it('compra ou venda sem operação é o que o controle aponta', () => {
    expect(linkState({ ...base, kind: 'compra' })).toBe('sem_operacao');
    expect(linkState({ ...base, kind: 'venda' })).toBe('sem_operacao');
  });

  it('a boleta ligada na conferência está explicada', () => {
    expect(linkState({ ...base, kind: 'compra', operationId: 'op-1' })).toBe('ligada');
  });

  it('aplicação e resgate de cotista ficam fora da esteira, sem alerta', () => {
    expect(linkState({ ...base, kind: 'aplicacao' })).toBe('fora_da_esteira');
    expect(linkState({ ...base, kind: 'resgate' })).toBe('fora_da_esteira');
  });

  it('a estornada não é alertada, mesmo sem operação', () => {
    expect(linkState({ reversed: true, operationId: null, kind: 'compra' })).toBe('estornada');
  });
});

describe('quantidade e valor da boleta', () => {
  it('compra: quantidade do ativo e o líquido com os custos', () => {
    const legs: BoardLeg[] = [
      { account: 'ativo', quantity: 100, amount: 543 },
      { account: 'a_pagar', quantity: null, amount: 543 },
    ];
    expect(boletaAmounts(legs)).toEqual({ quantity: 100, amount: 543 });
  });

  it('venda: o valor é o que entra no caixa, não o custo que baixou', () => {
    const legs: BoardLeg[] = [
      { account: 'ativo', quantity: -40, amount: -200 },
      { account: 'a_receber', quantity: null, amount: 260 },
    ];
    expect(boletaAmounts(legs)).toEqual({ quantity: 40, amount: 260 });
  });

  it('resgate: cotas e o valor a pagar', () => {
    const legs: BoardLeg[] = [
      { account: 'cotas', quantity: -10, amount: -1000 },
      { account: 'a_pagar', quantity: null, amount: 1000 },
    ];
    expect(boletaAmounts(legs)).toEqual({ quantity: 10, amount: 1000 });
  });

  it('sem perna conhecida, não inventa número', () => {
    expect(boletaAmounts([])).toEqual({ quantity: null, amount: null });
  });
});

describe('resumo do quadro', () => {
  it('conta as vigentes; as estornadas ficam à parte e não pesam nos alertas', () => {
    const summary = boardSummary([
      { link: 'ligada', settlement: 'liquidada' },
      { link: 'sem_operacao', settlement: 'a_liquidar' },
      { link: 'fora_da_esteira', settlement: 'a_liquidar' },
      { link: 'estornada', settlement: 'a_liquidar' },
    ]);
    expect(summary).toEqual({ total: 3, withoutOperation: 1, toSettle: 2, reversed: 1 });
  });
});

describe('filtro do quadro', () => {
  it('aceita o período e o vínculo', () => {
    expect(boardQuerySchema.safeParse({ de: '2026-12-01', ate: '2026-12-12' }).success).toBe(true);
    expect(boardQuerySchema.safeParse({ vinculo: 'sem_operacao' }).success).toBe(true);
  });

  it('recusa data que não existe, período invertido e vínculo desconhecido', () => {
    expect(boardQuerySchema.safeParse({ de: '2026-13-01' }).success).toBe(false);
    expect(boardQuerySchema.safeParse({ ate: '2026-02-30' }).success).toBe(false);
    expect(boardQuerySchema.safeParse({ de: '2026-12-12', ate: '2026-12-01' }).success).toBe(false);
    expect(boardQuerySchema.safeParse({ vinculo: 'qualquer' }).success).toBe(false);
  });
});
