import { describe, expect, it } from 'vitest';

import {
  applyFlowEdit,
  captureTotals,
  checkFlow,
  checkFlowDates,
  isFutureFlow,
  monthlyCapture,
  suggestCondominium,
} from './capitalFlows';

describe('o que se lança em cada tipo de fundo', () => {
  it('sem condomínio no Cadastro, nada se lança', () => {
    const result = checkFlow({ condominium: null, kind: 'aporte', offering: null });
    expect(result).toMatchObject({ ok: false, code: 'CONDOMINIO_NAO_INFORMADO' });
  });

  it('fundo fechado só capta em oferta nova, e a oferta precisa ser identificada', () => {
    expect(checkFlow({ condominium: 'fechado', kind: 'aporte', offering: '5ª emissão' })).toEqual({
      ok: true,
      channel: 'oferta',
      offering: '5ª emissão',
    });
    expect(checkFlow({ condominium: 'fechado', kind: 'aporte', offering: '  ' })).toMatchObject({
      ok: false,
      code: 'OFERTA_OBRIGATORIA',
    });
    expect(checkFlow({ condominium: 'fechado', kind: 'aporte', offering: null })).toMatchObject({
      ok: false,
      code: 'OFERTA_OBRIGATORIA',
    });
  });

  it('fundo fechado não tem resgate', () => {
    expect(checkFlow({ condominium: 'fechado', kind: 'resgate', offering: 'x' })).toMatchObject({
      ok: false,
      code: 'FECHADO_SO_CAPTA_EM_OFERTA',
    });
  });

  it('fundo aberto aceita aporte e resgate pelo canal de movimentação, sem oferta', () => {
    for (const kind of ['aporte', 'resgate'] as const) {
      expect(checkFlow({ condominium: 'aberto', kind, offering: 'lixo' })).toEqual({
        ok: true,
        channel: 'movimentacao',
        offering: null,
      });
    }
  });

  it('condomínio fora de aberto e fechado conta como não informado', () => {
    expect(checkFlow({ condominium: 'misto', kind: 'aporte', offering: 'x' })).toMatchObject({
      ok: false,
      code: 'CONDOMINIO_NAO_INFORMADO',
    });
  });
});

describe('captação por mês', () => {
  const flows = [
    { date: '2026-09-10', kind: 'aporte', amount: 1_000 },
    { date: '2026-09-20', kind: 'resgate', amount: 300 },
    { date: '2026-11-05', kind: 'aporte', amount: 500.5 },
    { date: '2025-01-01', kind: 'aporte', amount: 9_999 },
  ];

  it('aporte entra, resgate sai (negativo) e os meses sem lançamento aparecem zerados', () => {
    const months = monthlyCapture(flows, '2026-09-01', '2026-11-30');
    expect(months).toEqual([
      { month: '2026-09', inflows: 1000, outflows: -300, net: 700 },
      { month: '2026-10', inflows: 0, outflows: 0, net: 0 },
      { month: '2026-11', inflows: 500.5, outflows: 0, net: 500.5 },
    ]);
  });

  it('o lançamento fora da janela não conta', () => {
    const totals = captureTotals(monthlyCapture(flows, '2026-09-01', '2026-11-30'));
    expect(totals).toEqual({ inflows: 1500.5, outflows: -300, net: 1200.5 });
  });

  it('atravessa a virada do ano', () => {
    const months = monthlyCapture([], '2026-11-01', '2027-02-28');
    expect(months.map((m) => m.month)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });

  it('tipo desconhecido é ignorado, não vira aporte', () => {
    const months = monthlyCapture(
      [{ date: '2026-09-10', kind: 'amortizacao', amount: 50 }],
      '2026-09-01',
      '2026-09-30',
    );
    expect(months[0]).toEqual({ month: '2026-09', inflows: 0, outflows: 0, net: 0 });
  });
});

describe('sugestão de condomínio pelo perfil', () => {
  it('FII, FIAGRO, FIDC e FIP são fechados; multimercado é aberto; o resto não tem sugestão', () => {
    expect(suggestCondominium('FII')).toBe('fechado');
    expect(suggestCondominium('FIAGRO')).toBe('fechado');
    expect(suggestCondominium('FIDC')).toBe('fechado');
    expect(suggestCondominium('FIP')).toBe('fechado');
    expect(suggestCondominium('FIM')).toBe('aberto');
    expect(suggestCondominium('outro')).toBeNull();
  });
});

describe('datas de solicitação e de liquidação', () => {
  const today = '2026-12-11';

  it('o resgate exige a data de solicitação; o aporte, não', () => {
    expect(
      checkFlowDates({ kind: 'resgate', requestDate: null, settlementDate: today, today }),
    ).toMatchObject({ ok: false, code: 'SOLICITACAO_OBRIGATORIA' });
    expect(
      checkFlowDates({ kind: 'aporte', requestDate: null, settlementDate: today, today }),
    ).toEqual({ ok: true });
  });

  it('a liquidação pode ser futura (a liquidar), a solicitação não', () => {
    expect(
      checkFlowDates({
        kind: 'resgate',
        requestDate: '2026-12-10',
        settlementDate: '2027-01-15',
        today,
      }),
    ).toEqual({ ok: true });
    expect(
      checkFlowDates({
        kind: 'resgate',
        requestDate: '2026-12-12',
        settlementDate: '2027-01-15',
        today,
      }),
    ).toMatchObject({ ok: false, code: 'SOLICITACAO_FUTURA' });
  });

  it('a liquidação não vem antes da solicitação; no mesmo dia vale', () => {
    expect(
      checkFlowDates({
        kind: 'resgate',
        requestDate: '2026-12-10',
        settlementDate: '2026-12-09',
        today,
      }),
    ).toMatchObject({ ok: false, code: 'LIQUIDACAO_ANTES_DA_SOLICITACAO' });
    expect(
      checkFlowDates({
        kind: 'resgate',
        requestDate: '2026-12-10',
        settlementDate: '2026-12-10',
        today,
      }),
    ).toEqual({ ok: true });
  });

  it('a liquidação de hoje já é realizada; só a de amanhã em diante é a liquidar', () => {
    expect(isFutureFlow('2026-12-11', today)).toBe(false);
    expect(isFutureFlow('2026-12-12', today)).toBe(true);
  });
});

describe('correção do lançamento', () => {
  const current = {
    classId: 'c1',
    date: '2026-12-10',
    requestDate: '2026-12-08' as string | null,
    amount: 1000,
    quotas: null as number | null,
    offering: null as string | null,
    label: 'Cotista X' as string | null,
    note: null as string | null,
  };

  it('o que não veio fica como está e o que veio muda', () => {
    const { next, changed } = applyFlowEdit(current, { amount: 1500, note: 'ajustado' });
    expect(next).toEqual({ ...current, amount: 1500, note: 'ajustado' });
    expect(changed).toEqual(['amount', 'note']);
  });

  it('null limpa o campo', () => {
    const { next, changed } = applyFlowEdit(current, { label: null, requestDate: null });
    expect(next.label).toBeNull();
    expect(next.requestDate).toBeNull();
    expect(changed).toEqual(['requestDate', 'label']);
  });

  it('valor igual ao atual não conta como mudança', () => {
    const { changed } = applyFlowEdit(current, { amount: 1000, label: 'Cotista X' });
    expect(changed).toEqual([]);
  });
});
