import { describe, expect, it } from 'vitest';

import { checkReverse, type StoredEvent } from '../../utils/realEstateFlow';
import { cashflow, checkLedgerEntry, deriveLedger } from '../../utils/realEstateLedger';

let counter = 0;
const entry = (
  data: Record<string, unknown>,
  on: string | null = '2026-09-10',
  over: Partial<StoredEvent> = {},
): StoredEvent => {
  counter += 1;
  return {
    id: `l${counter}`,
    instrumentId: 'bv-204',
    kind: 'lancamento',
    proposalId: null,
    occurredOn: on,
    data: { tipo: 'despesa', descricao: 'Condomínio', valor: 1000, ...data },
    reversesId: null,
    recordedAt: `2026-10-01T10:00:${String(counter).padStart(2, '0')}.000Z`,
    recordedBy: 'u1',
    requestedBy: null,
    approvedBy: null,
    ...over,
  };
};
const reversal = (target: StoredEvent, motivo = 'lançado em duplicidade'): StoredEvent => {
  counter += 1;
  return {
    ...entry({ motivo }, '2026-10-02'),
    id: `r${counter}`,
    kind: 'estorno',
    reversesId: target.id,
    data: { motivo },
  };
};

describe('Despesas › lançamentos do imóvel', () => {
  it('lista do mais recente ao mais antigo e marca o estornado, sem tirá-lo da lista', () => {
    const a = entry({ descricao: 'IPTU', valor: 800, categoria: 'IPTU' }, '2026-08-05');
    const b = entry({ descricao: 'Condomínio', valor: 1000 }, '2026-09-10');
    const ledger = deriveLedger([a, b, reversal(a)]);
    expect(ledger.map((l) => l.description)).toEqual(['Condomínio', 'IPTU']);
    expect(ledger[1]).toMatchObject({ reversed: true, reversalReason: 'lançado em duplicidade' });
    expect(ledger[0].reversed).toBe(false);
  });

  it('ignora o fato sem data, sem tipo válido ou sem valor numérico', () => {
    const events = [
      entry({}, null),
      entry({ tipo: 'doação' }),
      entry({ valor: '1000' }),
      entry({ descricao: 'Água', valor: 90 }),
    ];
    expect(deriveLedger(events).map((l) => l.description)).toEqual(['Água']);
  });

  it('só lançamento entra: proposta e anotação ficam de fora', () => {
    const note = entry({ texto: 'vistoria' });
    note.kind = 'anotacao';
    expect(deriveLedger([note])).toEqual([]);
  });
});

describe('Despesas › conferência do lançamento', () => {
  const base = { date: '2026-09-10', kind: 'despesa', amount: 150, description: 'Água' };
  it('aceita o lançamento realizado', () => {
    expect(checkLedgerEntry(base, '2026-12-10')).toEqual({ ok: true });
  });
  it.each([
    [{ kind: 'doacao' }, 'TIPO_INVALIDO'],
    [{ description: '  ' }, 'DESCRICAO_OBRIGATORIA'],
    [{ amount: 0 }, 'VALOR_INVALIDO'],
    [{ amount: -10 }, 'VALOR_INVALIDO'],
    [{ amount: Number.NaN }, 'VALOR_INVALIDO'],
    [{ date: '2026-12-11' }, 'DATA_INVALIDA'],
    [{ date: '10/09/2026' }, 'DATA_INVALIDA'],
  ])('recusa %j', (change, code) => {
    expect(checkLedgerEntry({ ...base, ...change }, '2026-12-10')).toMatchObject({
      ok: false,
      code,
    });
  });
  it('um lançamento se estorna uma vez só', () => {
    const e = entry({});
    expect(checkReverse(e, [e])).toEqual({ ok: true });
    expect(checkReverse(e, [e, reversal(e)])).toMatchObject({ ok: false, code: 'JA_ESTORNADO' });
  });
});

describe('Despesas › fluxo de caixa realizado', () => {
  it('sem lançamento, o fluxo é vazio', () => {
    expect(cashflow([])).toMatchObject({ months: [], balance: 0, averageMonthlyOutflow: 0 });
  });

  it('zera os meses sem lançamento entre o primeiro e o último e acumula', () => {
    const ledger = deriveLedger([
      entry({ tipo: 'custo', descricao: 'ITBI', valor: 5000, categoria: 'ITBI' }, '2026-07-15'),
      entry({ tipo: 'despesa', valor: 1000 }, '2026-09-10'),
      entry({ tipo: 'receita', descricao: 'Aluguel', valor: 2500 }, '2026-09-20'),
    ]);
    const flow = cashflow(ledger);
    expect(flow.months.map((m) => m.month)).toEqual(['2026-07', '2026-08', '2026-09']);
    expect(flow.months.map((m) => m.balance)).toEqual([-5000, 0, 1500]);
    expect(flow.months.map((m) => m.accumulated)).toEqual([-5000, -5000, -3500]);
    expect(flow).toMatchObject({
      totalCustos: 5000,
      totalDespesas: 1000,
      totalReceitas: 2500,
      balance: -3500,
      first: '2026-07',
      last: '2026-09',
    });
    // (1.000 + 5.000) ÷ 3 meses, o do meio sem lançamento também conta.
    expect(flow.averageMonthlyOutflow).toBe(2000);
  });

  it('o estornado fica fora do fluxo', () => {
    const wrong = entry({ valor: 9000 }, '2026-09-01');
    const right = entry({ valor: 900 }, '2026-09-01');
    const flow = cashflow(deriveLedger([wrong, right, reversal(wrong)]));
    expect(flow.totalDespesas).toBe(900);
    expect(flow.months).toHaveLength(1);
  });

  it('soma centavos sem a deriva do ponto flutuante', () => {
    const ledger = deriveLedger([
      entry({ valor: 0.1 }, '2026-09-01'),
      entry({ valor: 0.2 }, '2026-09-02'),
    ]);
    expect(cashflow(ledger).totalDespesas).toBe(0.3);
  });

  it('agrupa por categoria, a maior primeiro, e diz "Sem categoria" quando falta', () => {
    const ledger = deriveLedger([
      entry({ categoria: 'IPTU', valor: 300 }, '2026-09-01'),
      entry({ categoria: 'IPTU', valor: 200 }, '2026-09-02'),
      entry({ valor: 700 }, '2026-09-03'),
    ]);
    expect(cashflow(ledger).byCategory).toEqual([
      { category: 'Sem categoria', kind: 'despesa', total: 700 },
      { category: 'IPTU', kind: 'despesa', total: 500 },
    ]);
  });

  it('vira o ano sem pular mês', () => {
    const flow = cashflow(deriveLedger([entry({}, '2025-11-30'), entry({}, '2026-02-01')]));
    expect(flow.months.map((m) => m.month)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });
});
