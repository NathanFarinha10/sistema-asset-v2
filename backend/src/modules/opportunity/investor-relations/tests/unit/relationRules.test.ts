import { describe, expect, it } from 'vitest';

import {
  checkDocument,
  partyStatus,
  planPartyMove,
  planTaskMove,
  QUEUE_PRIORITY,
  TASK_PRIORITIES,
} from '../../utils/relationRules';

const now = new Date('2026-12-09T12:00:00.000Z');

describe('documento da relação', () => {
  it('o lead pode não ter documento', () => {
    expect(checkDocument(undefined)).toEqual({ ok: true, document: null });
    expect(checkDocument('  ')).toEqual({ ok: true, document: null });
  });

  it('aceita CNPJ e CPF válidos, só com dígitos', () => {
    expect(checkDocument('11.222.333/0001-81')).toEqual({ ok: true, document: '11222333000181' });
    expect(checkDocument('529.982.247-25')).toEqual({ ok: true, document: '52998224725' });
  });

  it('recusa dígito verificador errado e preenchimento (regra 2 de dado)', () => {
    expect(checkDocument('11.222.333/0001-82').ok).toBe(false);
    expect(checkDocument('00000000000000').ok).toBe(false);
    expect(checkDocument('123').ok).toBe(false);
  });
});

describe('etapa da prospecção', () => {
  it('status vem da etapa', () => {
    expect(partyStatus('follow_up')).toBe('aberto');
    expect(partyStatus('fechada')).toBe('ganho');
    expect(partyStatus('perdida')).toBe('perdido');
  });

  it('recusa etapa inexistente e a mesma etapa', () => {
    expect(planPartyMove('inicio', 'xyz', {}, now)).toMatchObject({ code: 'ETAPA_INVALIDA' });
    expect(planPartyMove('inicio', 'inicio', {}, now)).toMatchObject({ code: 'MESMA_ETAPA' });
  });

  it('perder pede o motivo e grava o encerramento', () => {
    expect(planPartyMove('follow_up', 'perdida', {}, now)).toMatchObject({
      code: 'MOTIVO_OBRIGATORIO',
    });
    expect(planPartyMove('follow_up', 'perdida', { reason: 'Sem apetite' }, now)).toEqual({
      ok: true,
      closedAt: now,
      lostReason: 'Sem apetite',
    });
  });

  it('fechar grava a data e reabrir limpa a data e o motivo', () => {
    expect(planPartyMove('follow_up', 'fechada', {}, now)).toEqual({
      ok: true,
      closedAt: now,
      lostReason: null,
    });
    expect(planPartyMove('perdida', 'inicio', {}, now)).toEqual({
      ok: true,
      closedAt: null,
      lostReason: null,
    });
  });
});

describe('coluna da tarefa', () => {
  it('concluir resolve o item de Atividades e cancelar o cancela', () => {
    expect(planTaskMove('inicio', 'concluida', now)).toEqual({
      ok: true,
      doneAt: now,
      closeItem: 'RESOLVED',
    });
    expect(planTaskMove('inicio', 'cancelada', now)).toEqual({
      ok: true,
      doneAt: null,
      closeItem: 'CANCELED',
    });
  });

  it('mover entre colunas abertas não mexe no item', () => {
    expect(planTaskMove('inicio', 'follow_up', now)).toEqual({
      ok: true,
      doneAt: null,
      closeItem: null,
    });
  });

  it('tarefa encerrada não se move; corrigir é abrir outra', () => {
    expect(planTaskMove('concluida', 'inicio', now)).toMatchObject({ code: 'TAREFA_ENCERRADA' });
    expect(planTaskMove('inicio', 'inicio', now)).toMatchObject({ code: 'MESMA_COLUNA' });
    expect(planTaskMove('inicio', 'xyz', now)).toMatchObject({ code: 'COLUNA_INVALIDA' });
  });

  it('toda prioridade tem prioridade na fila de Atividades', () => {
    for (const p of TASK_PRIORITIES) {
      expect(QUEUE_PRIORITY[p.id as keyof typeof QUEUE_PRIORITY]).toBeTruthy();
    }
  });
});
