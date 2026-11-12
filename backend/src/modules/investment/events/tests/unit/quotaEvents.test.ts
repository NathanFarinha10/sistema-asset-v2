import { describe, expect, it } from 'vitest';

import {
  adjustQuota,
  checkDraft,
  eventCandidates,
  eventFactors,
  listNumber,
  periodReturn,
  quantityAtEvent,
  readEventList,
  type QuotaEvent,
  type QuotaPoint,
} from '../../utils/quotaEvents';

const p = (date: string, quotaValue: number, quotaCount: number | null): QuotaPoint => ({
  date,
  quotaValue,
  quotaCount,
  netAssets: quotaCount === null ? null : quotaValue * quotaCount,
});

/** O grupamento do FII BTowers, com os números da memória de cálculo. */
const btowers = () => [
  p('2020-12-28', 5.3198, 16_185_394),
  p('2020-12-29', 5.3212, 16_185_394),
  p('2020-12-30', 106.4399, 809_270),
  p('2020-12-31', 106.4613, 809_270),
];
const regroup: QuotaEvent = {
  date: '2020-12-30',
  kind: 'grupamento',
  amount: null,
  perQuota: null,
  factor: 16_185_394 / 809_270,
};

/**
 * A amortização do B2C Warehouse em 21/10/2022: R$ 2,4 mi saem com 7.212.208,53 cotas paradas,
 * e a cota vai de 1,068820 a 0,736067.
 */
const b2c = () => [
  p('2022-10-19', 1.068788, 7_212_208.528275),
  p('2022-10-20', 1.06882, 7_212_208.528275),
  p('2022-10-21', 0.736067, 7_212_208.528275),
  p('2022-10-24', 0.736157, 7_212_208.528275),
];
const amortization: QuotaEvent = {
  date: '2022-10-21',
  kind: 'amortizacao',
  amount: 2_399_999.92,
  perQuota: null,
  factor: null,
};

const dayReturn = (series: QuotaPoint[], index: number) =>
  series[index].quotaValue / series[index - 1].quotaValue - 1;

describe('pagamento ao cotista (amortização e rendimento)', () => {
  it('sem o evento, a amortização aparece como prejuízo de 31%', () => {
    expect(dayReturn(adjustQuota(b2c(), []).series, 2)).toBeLessThan(-0.31);
  });

  it('com o evento, o dia da amortização tem o retorno de um dia comum', () => {
    const { series } = adjustQuota(b2c(), [amortization]);
    // (0,736067 + 2.399.999,92 / 7.212.208,53) / 1,068820 − 1
    const expected = (0.736067 + 2_399_999.92 / 7_212_208.528275) / 1.06882 - 1;
    expect(dayReturn(series, 2)).toBeCloseTo(expected, 12);
    expect(Math.abs(dayReturn(series, 2))).toBeLessThan(0.001);
    // A cota de hoje não muda: o ajuste é todo no passado.
    expect(series[3].quotaValue).toBe(0.736157);
    expect(series[2].quotaValue).toBe(0.736067);
  });

  it('o valor por cota informado prevalece sobre o total', () => {
    const { series } = adjustQuota(b2c(), [{ ...amortization, amount: 1, perQuota: 0.3327 }]);
    expect(series[2].quotaValue / series[1].quotaValue).toBeCloseTo(
      (0.736067 + 0.3327) / 1.06882,
      12,
    );
  });

  it('o pagamento num dia sem carteira cai no dia seguinte da série', () => {
    const series = b2c().filter((x) => x.date !== '2022-10-21');
    expect(eventFactors(series, [amortization]).applied[0].date).toBe('2022-10-24');
  });

  it('sem quantidade de cotas nem valor por cota, o evento fica de fora em vez de virar número inventado', () => {
    const series = b2c().map((x) => ({ ...x, quotaCount: null }));
    const { applied, skipped } = eventFactors(series, [amortization]);
    expect(applied).toEqual([]);
    expect(skipped).toHaveLength(1);
  });

  it('sem evento aplicável, devolve a própria série', () => {
    const series = b2c();
    expect(adjustQuota(series, []).series).toBe(series);
  });
});

describe('grupamento e desdobramento', () => {
  it('o passado vai para a escala de hoje e a série fica contínua', () => {
    const { series } = adjustQuota(btowers(), [regroup]);
    expect(series[1].quotaValue / series[0].quotaValue).toBeCloseTo(5.3212 / 5.3198, 12);
    // Dia do evento: o retorno que o fundo teve, não +1.900%.
    expect(Math.abs(dayReturn(series, 2))).toBeLessThan(0.001);
    // A cota de depois do evento não muda.
    expect(series[2].quotaValue).toBe(106.4399);
  });

  it('o retorno do período deixa de ver o grupamento como ganho', () => {
    expect(periodReturn(btowers())).toBeGreaterThan(18);
    const adjusted = periodReturn(adjustQuota(btowers(), [regroup]).series);
    expect(adjusted).toBeCloseTo(106.4613 / ((5.3198 * 16_185_394) / 809_270) - 1, 9);
  });

  it('grupamento e pagamento se compõem', () => {
    const series = [...btowers(), p('2021-01-04', 90, 809_270)];
    const { series: adjusted } = adjustQuota(series, [
      regroup,
      {
        date: '2021-01-04',
        kind: 'rendimento',
        amount: 809_270 * 16.4613,
        perQuota: null,
        factor: null,
      },
    ]);
    expect(Math.abs(dayReturn(adjusted, 4))).toBeLessThan(1e-9);
    expect(Math.abs(dayReturn(adjusted, 2))).toBeLessThan(0.001);
  });
});

describe('candidatos: a série sugere, nunca registra', () => {
  it('grupamento: a cota sobe pelo fator que a quantidade cai, com o PL parado', () => {
    const [candidate, ...rest] = eventCandidates(btowers(), []);
    expect(rest).toEqual([]);
    expect(candidate).toMatchObject({ date: '2020-12-30', kind: 'grupamento' });
    expect(candidate.factor).toBeCloseTo(20, 3);
  });

  it('desdobramento é o mesmo evento ao contrário', () => {
    const [candidate] = eventCandidates(
      [p('2021-01-04', 100, 1000), p('2021-01-05', 25.01, 4000)],
      [],
    );
    expect(candidate).toMatchObject({ kind: 'grupamento', factor: 0.25 });
  });

  it('emissão, reavaliação e salto que não se compensa não são candidatos', () => {
    // Emissão: a quantidade sobe com a cota parada.
    expect(
      eventCandidates(
        [p('2020-11-27', 5.3178, 8_628_009), p('2020-11-30', 5.3159, 16_185_394)],
        [],
      ),
    ).toEqual([]);
    // Reavaliação: a cota sobe com a quantidade parada.
    expect(
      eventCandidates([p('2018-06-28', 4.1642, 8_625_376), p('2018-06-29', 4.8936, 8_625_376)], []),
    ).toEqual([]);
    // A emenda da lacuna do BTowers: cota ×5,7 e quantidade ×25,9.
    expect(
      eventCandidates([p('2014-11-21', 0.7974, 323_185), p('2017-06-05', 4.5591, 8_364_984)], []),
    ).toEqual([]);
  });

  it('sem quantidade não há como reconhecer candidato', () => {
    expect(
      eventCandidates([p('2020-12-29', 5.3212, null), p('2020-12-30', 106.4399, null)], []),
    ).toEqual([]);
  });

  it('a cota que cai mais de 2% com a quantidade parada é candidata a pagamento', () => {
    const [candidate] = eventCandidates(b2c(), []);
    expect(candidate).toMatchObject({ date: '2022-10-21', kind: 'pagamento' });
    expect(candidate.amount).toBeCloseTo(2_399_884, -2);
    expect(candidate.text).toContain('pode ser perda');
  });

  it('o dia que já tem evento registrado não aparece, nem o que cai no dia seguinte da série', () => {
    expect(eventCandidates(b2c(), [{ date: '2022-10-21' }])).toEqual([]);
    const gap = b2c().filter((x) => x.date !== '2022-10-21');
    expect(eventCandidates(gap, [{ date: '2022-10-21' }])).toEqual([]);
  });

  it('a queda pequena não é candidata', () => {
    expect(eventCandidates([p('2026-08-05', 7.33, 100), p('2026-08-06', 7.25, 100)], [])).toEqual(
      [],
    );
  });
});

describe('lista de eventos colada', () => {
  it('aceita ponto e vírgula, tabulação e espaço, e data brasileira ou ISO', () => {
    const list = readEventList('31/12/2020; 0,5076\n2021-01-29\t0,6255\n26/02/2021 0.71');
    expect(list.events).toEqual([
      { date: '2020-12-31', perQuota: 0.5076 },
      { date: '2021-01-29', perQuota: 0.6255 },
      { date: '2021-02-26', perQuota: 0.71 },
    ]);
    expect(list.errors).toEqual([]);
  });

  it('linha ruim não derruba a lista: volta com o motivo', () => {
    const list = readEventList(
      '31/02/2021; 0,70\nabc\n31/03/2021; -0,78\n30/04/2021; 0,81\n30/04/2021; 0,82',
    );
    expect(list.events).toEqual([{ date: '2021-04-30', perQuota: 0.81 }]);
    expect(list.errors.map((e) => [e.line, e.reason])).toEqual([
      [1, 'data inválida'],
      [2, 'esperado: data e valor por cota'],
      [3, 'valor por cota inválido'],
      [5, 'data repetida na lista'],
    ]);
  });

  it('número: vírgula é decimal e ponto é milhar; sem vírgula, o ponto é decimal', () => {
    expect(listNumber('1.234,56')).toBe(1234.56);
    expect(listNumber('0.5076')).toBe(0.5076);
    expect(listNumber('R$ 0,80')).toBe(0.8);
    expect(listNumber('oito')).toBeNull();
  });

  it('o total sai da quantidade de cotas do dia ou do seguinte', () => {
    const series = [p('2021-01-28', 1, 88_000), p('2021-02-01', 1, 88_500)];
    expect(quantityAtEvent(series, '2021-01-28')).toBe(88_000);
    expect(quantityAtEvent(series, '2021-01-29')).toBe(88_500);
    expect(quantityAtEvent(series, '2021-03-01')).toBeNull();
  });
});

describe('checkDraft', () => {
  const series = [p('2020-12-31', 100, 67_146.4)];
  const draft = {
    date: '2020-12-31',
    kind: 'rendimento' as const,
    amount: null,
    perQuota: 0.5076,
    factor: null,
  };

  it('completa o total pela quantidade de cotas do dia (HGI, 31/12/2020: R$ 34.083,51)', () => {
    const check = checkDraft(draft, series, [], '2026-11-12');
    expect(check).toMatchObject({ ok: true, quantity: 67_146.4 });
    expect(check.ok && check.event.amount).toBeCloseTo(34_083.51, 2);
  });

  it('completa o valor por cota quando só veio o total', () => {
    const check = checkDraft(
      { ...draft, perQuota: null, amount: 34_083.51 },
      series,
      [],
      '2026-11-12',
    );
    expect(check.ok && check.event.perQuota).toBeCloseTo(0.5076, 4);
  });

  it('recusa data futura, evento repetido, pagamento sem valor e grupamento sem fator', () => {
    expect(checkDraft({ ...draft, date: '2026-12-01' }, series, [], '2026-11-12')).toMatchObject({
      code: 'DATA_FUTURA',
    });
    expect(
      checkDraft(draft, series, [{ date: '2020-12-31', kind: 'rendimento' }], '2026-11-12'),
    ).toMatchObject({ code: 'EVENTO_JA_EXISTE' });
    // Outro tipo no mesmo dia pode.
    expect(
      checkDraft(draft, series, [{ date: '2020-12-31', kind: 'amortizacao' }], '2026-11-12'),
    ).toMatchObject({ ok: true });
    expect(checkDraft({ ...draft, perQuota: null }, series, [], '2026-11-12')).toMatchObject({
      code: 'VALOR_OBRIGATORIO',
    });
    expect(
      checkDraft({ ...draft, kind: 'grupamento', perQuota: null }, series, [], '2026-11-12'),
    ).toMatchObject({ code: 'FATOR_INVALIDO' });
  });
});
