import { describe, expect, it } from 'vitest';

import {
  checkDocument,
  partyStatus,
  planPartyMove,
  planRelationshipStatus,
  registryOf,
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
  const open = { registered: false };

  it('status vem da etapa', () => {
    expect(partyStatus('follow_up')).toBe('aberto');
    expect(partyStatus('fechada')).toBe('ganho');
    expect(partyStatus('perdida')).toBe('perdido');
  });

  it('recusa etapa inexistente e a mesma etapa', () => {
    expect(planPartyMove('inicio', 'xyz', open, now)).toMatchObject({ code: 'ETAPA_INVALIDA' });
    expect(planPartyMove('inicio', 'inicio', open, now)).toMatchObject({ code: 'MESMA_ETAPA' });
  });

  it('perder pede o motivo, grava o encerramento e não leva ao cadastro', () => {
    expect(planPartyMove('follow_up', 'perdida', open, now)).toMatchObject({
      code: 'MOTIVO_OBRIGATORIO',
    });
    expect(planPartyMove('follow_up', 'perdida', { ...open, reason: 'Sem apetite' }, now)).toEqual({
      ok: true,
      closedAt: now,
      lostReason: 'Sem apetite',
      registers: false,
    });
  });

  it('fechar grava a data e leva a relação ao cadastro', () => {
    expect(planPartyMove('follow_up', 'fechada', open, now)).toEqual({
      ok: true,
      closedAt: now,
      lostReason: null,
      registers: true,
    });
  });

  it('reabrir uma perdida limpa a data e o motivo, sem entrar no cadastro', () => {
    expect(planPartyMove('perdida', 'inicio', open, now)).toEqual({
      ok: true,
      closedAt: null,
      lostReason: null,
      registers: false,
    });
  });

  it('quem já está no cadastro não volta ao funil', () => {
    expect(planPartyMove('fechada', 'inicio', { registered: true }, now)).toMatchObject({
      code: 'RELACAO_JA_CADASTRADA',
    });
    expect(planPartyMove(null, 'inicio', { registered: true }, now)).toMatchObject({
      code: 'RELACAO_JA_CADASTRADA',
    });
  });
});

describe('cadastro pelo tipo', () => {
  it('investidor vai para Investidores; os demais tipos, para Parceiros', () => {
    expect(registryOf('investidor')).toBe('investidores');
    expect(registryOf('distribuidor')).toBe('parceiros');
    expect(registryOf('prestador')).toBe('parceiros');
    expect(registryOf('originador')).toBe('parceiros');
  });
});

describe('situação da relação cadastrada', () => {
  const registered = { registered: true };

  it('inativar pede o motivo e o guarda', () => {
    expect(planRelationshipStatus('ativo', 'inativo', registered)).toMatchObject({
      code: 'MOTIVO_OBRIGATORIO',
    });
    expect(
      planRelationshipStatus('ativo', 'inativo', { ...registered, reason: 'Encerrou a parceria' }),
    ).toEqual({ ok: true, status: 'inativo', inactiveReason: 'Encerrou a parceria' });
  });

  it('reativar limpa o motivo', () => {
    expect(planRelationshipStatus('inativo', 'ativo', registered)).toEqual({
      ok: true,
      status: 'ativo',
      inactiveReason: null,
    });
  });

  it('recusa repetir a situação e a relação que ainda está na prospecção', () => {
    expect(planRelationshipStatus('ativo', 'ativo', registered)).toMatchObject({
      code: 'MESMA_SITUACAO',
    });
    expect(planRelationshipStatus(null, 'inativo', { registered: false })).toMatchObject({
      code: 'RELACAO_FORA_DO_CADASTRO',
    });
  });
});
