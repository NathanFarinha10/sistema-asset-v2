import { describe, expect, it } from 'vitest';

import { dcfSensitivity, discountFlow } from '../../utils/dcf';

const m = (month: string, flow: number) => ({ month, flow });

describe('DCF do projeto', () => {
  it('o fluxo do próprio mês não é descontado', () => {
    const r = discountFlow([m('2026-09', 1000)], '2026-09-23', 12);
    expect(r.months[0].t).toBe(0);
    expect(r.months[0].factor).toBeCloseTo(1, 9);
    expect(r.presentValue).toBeCloseTo(1000, 6);
  });

  it('a taxa anual é convertida por equivalência composta, não dividida por doze', () => {
    // 12% a.a. em doze meses tem de descontar exatamente 12%; dividir por doze daria 1% ao mês e
    // 12,68% no ano, inflando o desconto do fluxo longo.
    const r = discountFlow([m('2027-09', 1000)], '2026-09-01', 12);
    expect(r.months[0].t).toBe(12);
    expect(r.presentValue).toBeCloseTo(1000 / 1.12, 9);
  });

  it('fluxo passado não entra: ele já virou caixa', () => {
    const r = discountFlow(
      [m('2026-01', 5000), m('2026-09', 1000), m('2027-09', 1000)],
      '2026-09-01',
      12,
    );
    expect(r.months).toHaveLength(2);
    expect(r.firstMonth).toBe('2026-09');
    expect(r.nominal).toBeCloseTo(2000);
  });

  it('desconto zero devolve o nominal', () => {
    const r = discountFlow([m('2026-09', 500), m('2028-09', 500)], '2026-09-01', 0);
    expect(r.presentValue).toBeCloseTo(r.nominal);
    expect(r.presentValue).toBeCloseTo(1000);
  });

  it('fluxo negativo à frente reduz o valor da posição', () => {
    // Aporte que ainda falta é valor a menos hoje, não a mais.
    const r = discountFlow([m('2026-10', -1000), m('2027-10', 3000)], '2026-09-01', 15);
    expect(r.presentValue).toBeLessThan(2000);
    expect(r.presentValue).toBeGreaterThan(0);
  });

  it('sem fluxo futuro, o valor é zero e nada quebra', () => {
    const r = discountFlow([m('2020-01', 9999)], '2026-09-01', 12);
    expect(r.presentValue).toBeCloseTo(0);
    expect(r.months).toHaveLength(0);
    expect(r.firstMonth).toBeNull();
    expect(r.perpetuityPresentValue).toBe(0);
  });

  it('perpetuidade só entra quando pedida, e exige taxa acima do crescimento', () => {
    const without = discountFlow([m('2026-09', 100), m('2026-10', 100)], '2026-09-01', 12);
    expect(without.perpetuityPresentValue).toBeCloseTo(0);

    const withGrowth = discountFlow([m('2026-09', 100), m('2026-10', 100)], '2026-09-01', 12, {
      perpetuityGrowthPct: 4,
    });
    expect(withGrowth.perpetuityPresentValue).toBeGreaterThan(0);
    expect(withGrowth.presentValue).toBeGreaterThan(without.presentValue);

    // g acima da taxa daria valor terminal negativo: não se usa.
    const impossible = discountFlow([m('2026-09', 100)], '2026-09-01', 4, {
      perpetuityGrowthPct: 12,
    });
    expect(impossible.perpetuityPresentValue).toBeCloseTo(0);
  });

  it('a sensibilidade cai conforme a taxa sobe', () => {
    const lines = dcfSensitivity([m('2027-09', 1000), m('2028-09', 1000)], '2026-09-01', 12);
    expect(lines.map((l) => l.ratePct)).toEqual([10, 11, 12, 13, 14]);
    for (let i = 1; i < lines.length; i++) {
      expect(lines[i].presentValue).toBeLessThan(lines[i - 1].presentValue);
    }
  });
});
