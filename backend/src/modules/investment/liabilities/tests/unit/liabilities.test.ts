import { describe, expect, it } from 'vitest';

import {
  checkDraft,
  concentration,
  firstNegativeDate,
  positions,
  type Movement,
} from '../../utils/liabilities';

/**
 * Os 8 testes de caracterização do sistema anterior (pacote cotistas), adaptados: os casos que
 * não eram defeito valem igual; os dois "defeito" estão invertidos (é o que a plataforma nova
 * corrige).
 */

const mov = (over: Partial<Movement>): Movement => ({
  id: 'm',
  roleId: 'c1',
  kind: 'aplicacao',
  quotationDate: '2026-01-02',
  quotas: 0,
  amount: 0,
  annulled: false,
  ...over,
});

describe('posição do cotista', () => {
  it('cotas líquidas = aplicações − resgates; o valor sai das cotas × a cota da carteira', () => {
    const p = positions([
      mov({ quotas: 1000, amount: 100_000 }),
      mov({ quotationDate: '2026-03-02', kind: 'resgate', quotas: 400, amount: 42_000 }),
    ]).get('c1');
    expect(p).toMatchObject({ quotas: 600, applied: 100_000, redeemed: 42_000, movements: 2 });
    expect((p?.quotas ?? 0) * 110).toBe(66_000);
  });

  it('corrigido: o come-cotas reduz as cotas (no sistema anterior, não reduzia)', () => {
    const p = positions([
      mov({ quotas: 1000, amount: 100_000 }),
      mov({ quotationDate: '2026-05-29', kind: 'come_cotas', quotas: 15, amount: 1_500 }),
    ]).get('c1');
    expect(p).toMatchObject({ quotas: 985, taxed: 1_500 });
  });

  it('uma posição por papel (pessoa × classe); anulada e posterior à data ficam de fora', () => {
    const map = positions(
      [
        mov({ quotas: 10 }),
        mov({ roleId: 'c2', quotas: 5 }),
        mov({ quotas: 7, annulled: true }),
        mov({ quotas: 3, quotationDate: '2026-12-01' }),
      ],
      '2026-06-30',
    );
    expect(map.get('c1')?.quotas).toBe(10);
    expect(map.get('c2')?.quotas).toBe(5);
  });

  it('as cotas nunca ficam negativas em nenhuma data', () => {
    const list = [
      mov({ quotas: 100 }),
      mov({ quotationDate: '2026-02-01', kind: 'resgate', quotas: 60 }),
      mov({ quotationDate: '2026-03-01', kind: 'resgate', quotas: 50 }),
    ];
    expect(firstNegativeDate(list, 'c1')).toBe('2026-03-01');
    expect(firstNegativeDate(list.slice(0, 2), 'c1')).toBeNull();
    // A aplicação e o resgate no mesmo dia: a aplicação entra primeiro.
    expect(
      firstNegativeDate(
        [mov({ kind: 'resgate', quotas: 10 }), mov({ kind: 'aplicacao', quotas: 10 })],
        'c1',
      ),
    ).toBeNull();
  });
});

describe('lançamento', () => {
  const draft = {
    kind: 'aplicacao' as const,
    quotationDate: '2026-11-10',
    settlementDate: '2026-11-11',
    quotas: 1000,
    amount: 101_877.31,
    quotaValue: null,
  };

  it('a cota sai de valor ÷ cotas, ou é a informada quando bate', () => {
    expect(checkDraft(draft, '2026-11-13')).toEqual({ ok: true, quotaValue: 101.87731 });
    expect(checkDraft({ ...draft, quotaValue: 101.877307 }, '2026-11-13')).toMatchObject({
      ok: true,
      quotaValue: 101.877307,
    });
    expect(checkDraft({ ...draft, quotaValue: 110 }, '2026-11-13')).toMatchObject({
      code: 'COTA_INCOERENTE',
    });
  });

  it('recusa cotas ou valor não positivos, cotização futura e liquidação antes da cotização', () => {
    expect(checkDraft({ ...draft, quotas: 0 }, '2026-11-13')).toMatchObject({
      code: 'COTAS_INVALIDAS',
    });
    expect(checkDraft({ ...draft, amount: -1 }, '2026-11-13')).toMatchObject({
      code: 'VALOR_INVALIDO',
    });
    expect(checkDraft(draft, '2026-11-09')).toMatchObject({ code: 'COTIZACAO_FUTURA' });
    expect(checkDraft({ ...draft, settlementDate: '2026-11-09' }, '2026-11-13')).toMatchObject({
      code: 'DATAS_INVALIDAS',
    });
  });
});

describe('concentração de cotistas', () => {
  const holders = [
    { roleId: 'a', quotas: 600 },
    { roleId: 'b', quotas: 300 },
    { roleId: 'c', quotas: 100 },
  ];

  it('com o cadastro completo: maior, top 5 e HHI sobre as cotas do fundo', () => {
    const r = concentration(holders, 1000);
    expect(r).toMatchObject({ largestPct: 60, top5Pct: 100, coveragePct: 100, complete: true });
    expect(r.hhi).toBeCloseTo(0.36 + 0.09 + 0.01, 12);
  });

  it('corrigido: com só parte do passivo cadastrada, o percentual é sobre o fundo e a cobertura aparece', () => {
    // Um cotista de 600 cotas num fundo de 10.000: 6%, não 100%.
    const r = concentration([holders[0]], 10_000);
    expect(r).toMatchObject({ largestPct: 6, coveragePct: 6, complete: false });
  });

  it('sem carteira, a base é o cadastro e a cobertura não existe', () => {
    const r = concentration(holders, null);
    expect(r).toMatchObject({ largestPct: 60, coveragePct: null, complete: false });
  });

  it('lista vazia não divide por zero; quem zerou não conta', () => {
    expect(concentration([], null)).toMatchObject({ largestPct: 0, hhi: 0, top5Pct: 0 });
    expect(concentration([{ roleId: 'z', quotas: 0 }], 100).holders).toEqual([]);
  });
});
