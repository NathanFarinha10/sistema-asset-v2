import { describe, expect, it } from 'vitest';

import { decideApproval } from './approvals';

const pending = { status: 'pendente', requestedBy: 'u-ana' };
const ana = { userId: 'u-ana', capable: true };
const bia = { userId: 'u-bia', capable: true };
const caio = { userId: 'u-caio', capable: false };

describe('segundo olho (pacote atividades)', () => {
  it('quem pede nunca aprova nem devolve o próprio pedido, mesmo com a capacidade', () => {
    expect(decideApproval(pending, 'aprovar', ana, null)).toMatchObject({
      ok: false,
      code: 'AUTOAPROVACAO',
    });
    expect(decideApproval(pending, 'devolver', ana, 'errei')).toMatchObject({
      ok: false,
      code: 'AUTOAPROVACAO',
    });
  });

  it('outra pessoa, com a capacidade do tipo, aprova', () => {
    expect(decideApproval(pending, 'aprovar', bia, null)).toEqual({ ok: true, status: 'aprovado' });
  });

  it('sem a capacidade do tipo não decide', () => {
    expect(decideApproval(pending, 'aprovar', caio, null)).toMatchObject({
      ok: false,
      code: 'SEM_PERMISSAO',
    });
  });

  it('devolver pede o motivo', () => {
    expect(decideApproval(pending, 'devolver', bia, null)).toMatchObject({
      ok: false,
      code: 'MOTIVO_OBRIGATORIO',
    });
    expect(decideApproval(pending, 'devolver', bia, 'data errada')).toEqual({
      ok: true,
      status: 'devolvido',
    });
  });

  it('cancelar é de quem pediu', () => {
    expect(decideApproval(pending, 'cancelar', ana, null)).toEqual({
      ok: true,
      status: 'cancelado',
    });
    expect(decideApproval(pending, 'cancelar', bia, null)).toMatchObject({
      ok: false,
      code: 'SO_QUEM_PEDIU',
    });
  });

  it('o pedido direcionado é decidido só por quem foi escolhido, mesmo que tenha sido quem pediu', () => {
    const toCaio = { ...pending, assignedTo: 'u-caio' };
    expect(decideApproval(toCaio, 'aprovar', caio, null)).toEqual({ ok: true, status: 'aprovado' });
    expect(decideApproval(toCaio, 'devolver', caio, null)).toMatchObject({
      code: 'MOTIVO_OBRIGATORIO',
    });
    expect(decideApproval(toCaio, 'aprovar', bia, null)).toMatchObject({
      ok: false,
      code: 'NAO_E_O_APROVADOR',
    });
    const toAna = { ...pending, assignedTo: 'u-ana' };
    expect(decideApproval(toAna, 'aprovar', ana, null)).toEqual({ ok: true, status: 'aprovado' });
    expect(decideApproval(toCaio, 'cancelar', ana, null)).toEqual({
      ok: true,
      status: 'cancelado',
    });
  });

  it('pedido fechado não recebe outra decisão', () => {
    for (const status of ['aprovado', 'devolvido', 'cancelado']) {
      expect(decideApproval({ ...pending, status }, 'aprovar', bia, null)).toMatchObject({
        ok: false,
        code: 'PEDIDO_FECHADO',
      });
    }
  });
});
