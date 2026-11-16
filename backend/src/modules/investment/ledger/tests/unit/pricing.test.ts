import { describe, expect, it } from 'vitest';

import {
  checkQuota,
  choosePrices,
  PRICING_POLICY,
  type PriceObservation,
} from '../../utils/pricing';

/** Casos reais do DAMA (pacote livro-e-cota-gerencial, seção "Preços" e armadilhas 2 e 3). */
const SENIOR_V = 'senior-v';
const RECD11 = 'recd11';

const observations: PriceObservation[] = [
  // 03/08/2026: o XML traz a Senior V com o PU da Mezanino I (armadilha 2).
  {
    instrumentId: SENIOR_V,
    date: '2026-08-03',
    source: 'xml_anbima',
    price: 120.41,
    ref: 'xml-0308',
  },
  {
    instrumentId: SENIOR_V,
    date: '2026-08-03',
    source: 'memoria_de_calculo',
    price: 100.94,
    ref: 'mem-0308',
  },
  // RECD11: cota de oferta pelo valor patrimonial em 03/08, bolsa em 25/08 (armadilha 3).
  {
    instrumentId: RECD11,
    date: '2026-08-03',
    source: 'xml_anbima',
    price: 6.688063,
    ref: 'xml-0308',
  },
  {
    instrumentId: RECD11,
    date: '2026-08-03',
    source: 'memoria_de_calculo',
    price: 6.69,
    ref: 'mem-0308',
  },
  { instrumentId: RECD11, date: '2026-08-25', source: 'xml_anbima', price: 5.4, ref: 'xml-2508' },
  {
    instrumentId: RECD11,
    date: '2026-09-24',
    source: 'memoria_de_calculo',
    price: 5.45,
    ref: 'mem-2409',
  },
];
const instruments = [
  { instrumentId: SENIOR_V, houseFund: true },
  { instrumentId: RECD11, houseFund: false },
];

describe('hierarquia de preços', () => {
  it('cota de fundo da casa: a memória vence o PU do administrador no mesmo dia', () => {
    const prices = choosePrices(observations, instruments, '2026-08-03');
    expect(prices.get(SENIOR_V)).toMatchObject({ price: 100.94, source: 'memoria_de_calculo' });
  });

  it('demais ativos: no mesmo dia, o administrador vence a memória', () => {
    const prices = choosePrices(observations, instruments, '2026-08-03');
    expect(prices.get(RECD11)).toMatchObject({ price: 6.688063, source: 'xml_anbima' });
  });

  it('o preço mais recente até o dia vence a precedência; preço do futuro não entra', () => {
    expect(choosePrices(observations, instruments, '2026-08-25').get(RECD11)).toMatchObject({
      price: 5.4,
      date: '2026-08-25',
    });
    expect(choosePrices(observations, instruments, '2026-09-30').get(RECD11)).toMatchObject({
      price: 5.45,
      source: 'memoria_de_calculo',
    });
  });

  it('preço antigo ainda vale, marcado; até 4 dias corridos é atual', () => {
    const tuesday = choosePrices(observations, instruments, '2026-09-28').get(RECD11);
    expect(tuesday).toMatchObject({ ageDays: 4, stale: false });
    const later = choosePrices(observations, instruments, '2026-11-05').get(RECD11);
    expect(later).toMatchObject({ ageDays: 42, stale: true, ref: 'mem-2409' });
  });

  it('ativo sem preço até o dia fica de fora; preço negativo é descartado', () => {
    expect(choosePrices(observations, instruments, '2026-08-02').size).toBe(0);
    const negative = choosePrices(
      [{ instrumentId: RECD11, date: '2026-08-03', source: 'xml_anbima', price: -1, ref: null }],
      instruments,
      '2026-08-03',
    );
    expect(negative.has(RECD11)).toBe(false);
  });

  it('fonte fora da precedência fica por último no mesmo dia', () => {
    const prices = choosePrices(
      [
        { instrumentId: RECD11, date: '2026-08-03', source: 'planilha', price: 9, ref: null },
        {
          instrumentId: RECD11,
          date: '2026-08-03',
          source: 'memoria_de_calculo',
          price: 6.69,
          ref: null,
        },
      ],
      instruments,
      '2026-08-03',
    );
    expect(prices.get(RECD11)?.source).toBe('memoria_de_calculo');
  });
});

describe('selo da cota gerencial', () => {
  // XML de 25/08/2026: PL R$ 37.975.526,52, cota 6,8584638.
  const official = {
    source: 'xml_anbima',
    date: '2026-08-25',
    quotaValue: 6.8584638,
    netAssets: 37_975_526.52,
    ref: 'xml-2508',
  };

  it('dentro de 1 pb da cota do administrador, a cota gerencial é oficial', () => {
    const check = checkQuota({ quotaValue: 6.8588, netAssets: 37_975_726 }, 0, official);
    expect(check.status).toBe('oficial');
    expect(check.differenceBps).toBeCloseTo(0.49, 2);
    expect(check.netAssetsDifference).toBeCloseTo(199.48, 2);
  });

  it('acima de 1 pb é quebra, com a diferença', () => {
    const check = checkQuota({ quotaValue: 6.8592, netAssets: 37_980_000 }, 0, official);
    expect(check.status).toBe('quebra');
    expect(check.differenceBps).toBeCloseTo(1.07, 2);
  });

  it('sem cota oficial: gerencial com preços atuais, estimada com preço antigo', () => {
    const valuation = { quotaValue: 6.87, netAssets: 38_000_000 };
    expect(checkQuota(valuation, 0, null).status).toBe('gerencial');
    expect(checkQuota(valuation, 3, null)).toEqual({
      status: 'estimado',
      differenceBps: null,
      netAssetsDifference: null,
    });
  });

  it('sem cota gerencial (falta preço) é incompleta, mesmo com a oficial', () => {
    expect(checkQuota({ quotaValue: null, netAssets: 0 }, 0, official).status).toBe('incompleta');
  });

  it('a tolerância é a da política', () => {
    expect(PRICING_POLICY.toleranceBps).toBe(1);
    const loose = { ...PRICING_POLICY, toleranceBps: 5 };
    expect(checkQuota({ quotaValue: 6.8592, netAssets: 0 }, 0, official, loose).status).toBe(
      'oficial',
    );
  });
});
