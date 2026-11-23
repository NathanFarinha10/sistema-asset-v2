import { describe, expect, it } from 'vitest';

import {
  applyAccountPatch,
  checkAccount,
  primaryDemotions,
  type AccountFields,
} from '../../utils/fundAccount';

// DAMA: a única conta do sistema anterior, "CETIP", de liquidação, só com o número.
const cetip: AccountFields = {
  classId: null,
  label: 'CETIP',
  kind: 'liquidacao',
  bankCode: null,
  bankName: null,
  branch: null,
  accountNumber: '12345',
  accountDigit: null,
  accountType: null,
  currency: 'BRL',
  identifier: null,
  primary: false,
  notes: null,
};

describe('contas do fundo (pacote pagina-fundo, regra 6)', () => {
  it('a conta de liquidação só com o número é aceita', () => {
    expect(checkAccount(cetip, [])).toEqual({ ok: true });
  });

  it('a conta bancária pede banco, agência e número; a do exterior, o identificador', () => {
    expect(checkAccount({ ...cetip, kind: 'bancaria' }, [])).toMatchObject({
      code: 'CONTA_BANCARIA_INCOMPLETA',
    });
    expect(
      checkAccount({ ...cetip, kind: 'bancaria', bankCode: '341', branch: '0001' }, []),
    ).toEqual({ ok: true });
    expect(checkAccount({ ...cetip, kind: 'exterior' }, [])).toMatchObject({
      code: 'CONTA_EXTERIOR_SEM_IDENTIFICADOR',
    });
  });

  it('a classe titular tem de ser do fundo (armadilha 9)', () => {
    expect(checkAccount({ ...cetip, classId: 'outra' }, ['c-1'])).toMatchObject({
      code: 'CLASSE_DE_OUTRO_FUNDO',
    });
    expect(checkAccount({ ...cetip, classId: 'c-1' }, ['c-1'])).toEqual({ ok: true });
  });

  it('só uma principal: marcar uma tira a marca das outras', () => {
    const open = [
      { id: 'a', primary: true },
      { id: 'b', primary: false },
    ];
    expect(primaryDemotions(open, { id: null, primary: true })).toEqual(['a']);
    expect(primaryDemotions(open, { id: 'a', primary: true })).toEqual([]);
    expect(primaryDemotions(open, { id: 'b', primary: false })).toEqual([]);
  });

  it('a edição só conta o que mudou', () => {
    const r = applyAccountPatch(cetip, { label: 'CETIP', primary: true, notes: null });
    expect(r.changed).toEqual(['primary']);
    expect(r.fields.primary).toBe(true);
  });
});
