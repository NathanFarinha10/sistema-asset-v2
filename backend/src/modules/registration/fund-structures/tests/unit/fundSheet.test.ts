import { describe, expect, it } from 'vitest';

import { applyFundEdit, emptyFund } from '../../utils/fundEdit';
import {
  applyClassSheetPatch,
  checkPerformance,
  effectiveSheet,
  emptyClassSheet,
  emptyFundSheet,
  NO_PERFORMANCE,
  NO_TERMS,
  type Performance,
} from '../../utils/fundSheet';

const by = { author: 'u-1', at: new Date('2026-11-17T12:00:00.000Z') };
const perf = (patch: Partial<Performance>): Performance => ({ ...NO_PERFORMANCE, ...patch });
const twentyOverCdi = perf({
  fee: 20,
  hurdleKind: 'percentual',
  hurdleIndex: 'CDI',
  hurdleValue: 100,
  period: 'semestral',
  method: 'passivo',
  highWaterMark: true,
});

describe('taxa de performance (pacote pagina-fundo, decisão 4)', () => {
  it('20% do que exceder 100% do CDI, semestral, método passivo, com linha d’água', () => {
    expect(checkPerformance(twentyOverCdi)).toEqual({ ok: true });
  });

  it('sem taxa, nada mais pode estar preenchido', () => {
    expect(checkPerformance(NO_PERFORMANCE)).toEqual({ ok: true });
    expect(checkPerformance(perf({ hurdleIndex: 'CDI' }))).toMatchObject({
      code: 'PERFORMANCE_SEM_TAXA',
    });
  });

  it('com taxa, pede a régua, o valor certo para a forma, a periodicidade e o método', () => {
    expect(checkPerformance(perf({ fee: 20 }))).toMatchObject({ code: 'PERFORMANCE_SEM_REGUA' });
    expect(checkPerformance({ ...twentyOverCdi, hurdleValue: null })).toMatchObject({
      code: 'PERFORMANCE_SEM_PERCENTUAL',
    });
    expect(
      checkPerformance({
        ...twentyOverCdi,
        hurdleKind: 'spread',
        hurdleIndex: 'IPCA',
        hurdleValue: 0,
      }),
    ).toMatchObject({ code: 'PERFORMANCE_SEM_SPREAD' });
    expect(checkPerformance({ ...twentyOverCdi, hurdleKind: 'indice' })).toMatchObject({
      code: 'PERFORMANCE_INDICE_COM_VALOR',
    });
    expect(checkPerformance({ ...twentyOverCdi, method: null })).toMatchObject({
      code: 'PERFORMANCE_SEM_PERIODO',
    });
  });
});

describe('edição da ficha do fundo', () => {
  it('a ficha muda por grupo, com fonte manual própria', () => {
    const r = applyFundEdit(
      emptyFund('DAMA'),
      {},
      { sheet: { performance: twentyOverCdi, targetAudience: 'qualificado', minMovement: 1000 } },
      [],
      by,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.changed).toEqual(['ficha.performance', 'ficha.targetAudience', 'ficha.minimums']);
    expect(r.fields.sheet.targetAudience).toBe('qualificado');
    expect(r.fieldSources['ficha.performance'].fonte).toBe('manual');
  });

  it('a performance incompleta é recusada; a agência de rating pede o CNPJ', () => {
    expect(
      applyFundEdit(emptyFund('X'), {}, { sheet: { performance: perf({ fee: 20 }) } }, [], by),
    ).toMatchObject({ ok: false, code: 'PERFORMANCE_SEM_REGUA' });
    expect(
      applyFundEdit(
        emptyFund('X'),
        {},
        { sheet: { ratingAgency: { cnpj: null, name: 'Agência' } } },
        [],
        by,
      ),
    ).toMatchObject({ ok: false, code: 'PRESTADOR_SEM_CNPJ' });
  });
});

describe('ficha da classe', () => {
  it('os prazos da classe pedem a contagem', () => {
    const r = applyClassSheetPatch(emptyClassSheet(), { terms: { redemptionQuotaDays: 30 } });
    expect(r).toMatchObject({ error: { code: 'PRAZO_SEM_CONTAGEM' } });
  });

  it('a classe se sobrepõe ao fundo campo a campo; o vazio vale o do fundo (regra 4)', () => {
    const fund = {
      managementFee: 1,
      administrationFee: 0.2,
      custodyFee: null,
      terms: { ...NO_TERMS, redemptionQuotaDays: 30, termsDayCount: 'corridos' },
      sheet: { ...emptyFundSheet(), targetAudience: 'geral', performance: twentyOverCdi },
    };
    const klass = {
      managementFee: 1.5,
      administrationFee: null,
      custodyFee: null,
      sheet: { ...emptyClassSheet(), targetAudience: 'qualificado' },
    };
    const sheet = effectiveSheet(fund, klass);
    expect(sheet.managementFee).toEqual({ value: 1.5, origin: 'classe' });
    expect(sheet.administrationFee).toEqual({ value: 0.2, origin: 'fundo' });
    expect(sheet.targetAudience).toEqual({ value: 'qualificado', origin: 'classe' });
    expect(sheet.performance.origin).toBe('fundo');
    expect(sheet.terms.value.redemptionQuotaDays).toBe(30);
    expect(sheet.terms.origin).toBe('fundo');
  });
});
