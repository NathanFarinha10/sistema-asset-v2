import { describe, expect, it } from 'vitest';

import {
  addWeekdays,
  parseDecimalInput,
  parseLedgerState,
  withLedgerState,
} from '../../utils/ledgerQuery';

const ID = '2c0ad88a-4709-4b78-a57f-e43fdb317eba';

describe('estado do Livro de transações na URL', () => {
  it('lê o livro, o lançamento aberto e o fluxo de lançar; valor inválido é ignorado', () => {
    expect(parseLedgerState(new URLSearchParams(`classe=${ID}&lancamento=${ID}&lancar=1`))).toEqual(
      {
        classId: ID,
        entryId: ID,
        posting: true,
      }
    );
    expect(parseLedgerState(new URLSearchParams('classe=x&lancar=sim'))).toEqual({
      classId: null,
      entryId: null,
      posting: false,
    });
  });

  it('mudar o estado preserva o contexto da URL', () => {
    expect(
      withLedgerState(new URLSearchParams(`data=2026-10-01&lancamento=${ID}`), {
        entryId: null,
        posting: true,
      }).toString()
    ).toBe('data=2026-10-01&lancar=1');
  });
});

describe('campos da boleta', () => {
  it('número com vírgula ou ponto decimal; milhar com ponto; vazio e texto não viram zero', () => {
    expect(parseDecimalInput('1.234,56')).toBe(1234.56);
    expect(parseDecimalInput('1234.56')).toBe(1234.56);
    expect(parseDecimalInput('40740')).toBe(40740);
    expect(parseDecimalInput('')).toBeNaN();
    expect(parseDecimalInput('abc')).toBeNaN();
  });

  it('D+2 em dias úteis pula o fim de semana', () => {
    expect(addWeekdays('2026-09-25', 2)).toBe('2026-09-29');
    expect(addWeekdays('2026-09-28', 2)).toBe('2026-09-30');
  });
});
