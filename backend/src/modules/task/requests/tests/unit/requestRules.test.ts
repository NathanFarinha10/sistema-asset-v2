import { describe, expect, it } from 'vitest';

import { applyRequestAction } from '../../utils/requestRules';

const nova = { status: 'nova', areaSlug: null, queueItemId: null };
const triada = { status: 'triada', areaSlug: 'backoffice', queueItemId: null };
const emAtendimento = { status: 'em_atendimento', areaSlug: 'backoffice', queueItemId: 'q1' };

describe('solicitações', () => {
  it('a triagem escolhe a área enquanto a solicitação não virou tarefa', () => {
    expect(applyRequestAction(nova, { type: 'triar', areaSlug: 'backoffice' })).toEqual({
      ok: true,
      status: 'triada',
    });
    expect(applyRequestAction(triada, { type: 'triar', areaSlug: 'gestao' })).toMatchObject({
      ok: true,
    });
    expect(applyRequestAction(emAtendimento, { type: 'triar', areaSlug: 'gestao' })).toMatchObject({
      ok: false,
      code: 'JA_VIROU_TAREFA',
    });
  });

  it('só vira tarefa depois da triagem, e uma vez só', () => {
    expect(applyRequestAction(nova, { type: 'converter' })).toMatchObject({
      ok: false,
      code: 'SEM_AREA',
    });
    expect(applyRequestAction(triada, { type: 'converter' })).toEqual({
      ok: true,
      status: 'em_atendimento',
    });
    expect(applyRequestAction(emAtendimento, { type: 'converter' })).toMatchObject({
      ok: false,
      code: 'JA_VIROU_TAREFA',
    });
  });

  it('encerrar pede a resposta ou o motivo', () => {
    expect(
      applyRequestAction(nova, { type: 'encerrar', outcome: 'recusada', note: null }),
    ).toMatchObject({ ok: false, code: 'RESPOSTA_OBRIGATORIA' });
    expect(
      applyRequestAction(emAtendimento, {
        type: 'encerrar',
        outcome: 'atendida',
        note: 'Enviado o extrato por e-mail.',
      }),
    ).toEqual({ ok: true, status: 'atendida' });
  });

  it('solicitação encerrada não muda mais', () => {
    for (const status of ['atendida', 'recusada']) {
      expect(applyRequestAction({ ...triada, status }, { type: 'converter' })).toMatchObject({
        ok: false,
        code: 'SOLICITACAO_FECHADA',
      });
    }
  });
});
