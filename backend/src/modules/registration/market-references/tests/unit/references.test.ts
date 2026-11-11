import { describe, expect, it } from 'vitest';

import {
  applyCorrections,
  calendarYear,
  checkCorrection,
  checkHoliday,
  checkNewSeries,
} from '../../utils/references';

describe('applyCorrections', () => {
  const quotes = [
    { date: '2026-11-03', value: 0.0551 },
    { date: '2026-11-04', value: 0.0551 },
  ];

  it('mantém o ponto da fonte quando não há correção', () => {
    expect(applyCorrections(quotes, [])).toEqual(quotes);
  });

  it('vale a correção mais recente da data, e a fonte não é reescrita', () => {
    const out = applyCorrections(quotes, [
      { date: '2026-11-04', value: 0.06, appliedAt: '2026-11-10T12:00:00.000Z' },
      { date: '2026-11-04', value: 0.0552, appliedAt: '2026-11-11T09:00:00.000Z' },
    ]);
    expect(out).toEqual([
      { date: '2026-11-03', value: 0.0551 },
      { date: '2026-11-04', value: 0.0552 },
    ]);
    expect(quotes[1].value).toBe(0.0551);
  });

  it('acrescenta o ponto que a fonte não trouxe, na ordem da data', () => {
    const out = applyCorrections(quotes, [
      { date: '2026-11-02', value: 0.055, appliedAt: '2026-11-11T09:00:00.000Z' },
    ]);
    expect(out.map((q) => q.date)).toEqual(['2026-11-02', '2026-11-03', '2026-11-04']);
  });
});

describe('checkCorrection', () => {
  const base = { kind: 'taxa_diaria' as const, value: 0.05, current: 0.04, today: '2026-11-11' };

  it('aceita um dia útil passado com valor diferente', () => {
    expect(checkCorrection({ ...base, date: '2026-11-10' })).toEqual({ ok: true });
  });

  it('recusa data futura', () => {
    expect(checkCorrection({ ...base, date: '2026-11-12' })).toMatchObject({ code: 'DATA_FUTURA' });
  });

  it('recusa fim de semana na série diária', () => {
    expect(checkCorrection({ ...base, date: '2026-11-08' })).toMatchObject({
      code: 'DATA_FORA_DO_PADRAO',
    });
  });

  it('pede o dia 1º no índice mensal', () => {
    const monthly = { ...base, kind: 'inflacao_mensal' as const };
    expect(checkCorrection({ ...monthly, date: '2026-10-15' })).toMatchObject({
      code: 'DATA_FORA_DO_PADRAO',
    });
    // 01/11/2026 é domingo: o índice mensal não olha o dia da semana.
    expect(checkCorrection({ ...monthly, date: '2026-11-01' })).toEqual({ ok: true });
  });

  it('recusa o valor que o ponto já tem', () => {
    expect(checkCorrection({ ...base, date: '2026-11-10', value: 0.04 })).toMatchObject({
      code: 'SEM_MUDANCA',
    });
  });
});

describe('checkNewSeries', () => {
  const existing = [{ code: 'CDI', providerCode: '12', source: 'bcb' }];

  it('aceita código e número novos', () => {
    expect(
      checkNewSeries({ code: 'TR', kind: 'taxa_diaria', providerCode: '226' }, existing),
    ).toEqual({ ok: true });
  });

  it('recusa código repetido, número repetido e código fora do padrão', () => {
    expect(
      checkNewSeries({ code: 'CDI', kind: 'taxa_diaria', providerCode: '226' }, existing),
    ).toMatchObject({ code: 'SERIE_JA_EXISTE' });
    expect(
      checkNewSeries({ code: 'CDI2', kind: 'taxa_diaria', providerCode: '12' }, existing),
    ).toMatchObject({ code: 'SERIE_JA_EXISTE' });
    expect(
      checkNewSeries({ code: 'tr', kind: 'taxa_diaria', providerCode: '226' }, existing),
    ).toMatchObject({ code: 'CODIGO_INVALIDO' });
  });
});

describe('calendarYear', () => {
  it('2026 tem os 13 feriados nacionais (12 em dia de semana) e 249 dias úteis', () => {
    const c = calendarYear(2026, []);
    expect(c.rows).toHaveLength(13);
    expect(c.rows[0]).toMatchObject({ date: '2026-01-01', origin: 'anbima' });
    expect(c.businessDays).toBe(249);
  });

  it('o feriado lançado na praça nacional tira um dia útil; o de outra praça, não', () => {
    const national = calendarYear(2026, [
      { id: 'a', calendar: 'nacional', date: '2026-07-09', name: 'Extraordinário' },
    ]);
    expect(national.businessDays).toBe(248);
    const local = calendarYear(2026, [
      { id: 'b', calendar: 'sao_paulo', date: '2026-07-09', name: 'Revolução de 1932' },
    ]);
    expect(local.businessDays).toBe(249);
    expect(local.rows.find((r) => r.id === 'b')).toMatchObject({ origin: 'lancado' });
  });
});

describe('checkHoliday', () => {
  it('recusa repetir o feriado calculado ou o já lançado na praça', () => {
    expect(checkHoliday({ calendar: 'nacional', date: '2026-12-25' }, [])).toMatchObject({
      code: 'FERIADO_JA_EXISTE',
    });
    const launched = [{ id: 'a', calendar: 'b3', date: '2026-12-24', name: 'Sem pregão' }];
    expect(checkHoliday({ calendar: 'b3', date: '2026-12-24' }, launched)).toMatchObject({
      code: 'FERIADO_JA_EXISTE',
    });
    expect(checkHoliday({ calendar: 'sao_paulo', date: '2026-12-24' }, launched)).toEqual({
      ok: true,
    });
  });
});
