import { describe, expect, it } from 'vitest';

import {
  buildRealEstateView,
  type PropertyEntry,
  type PropertyInput,
} from '../../utils/realEstateView';

const property = (id: string, name: string, over: Partial<PropertyInput> = {}): PropertyInput => ({
  instrumentId: id,
  name,
  development: 'Bella',
  tower: 'Aurora',
  unit: name.split(' ').pop() ?? null,
  registration: null,
  registry: null,
  ...over,
});

const entry = (
  instrumentId: string,
  date: string,
  value: number,
  over: Partial<PropertyEntry> = {},
): PropertyEntry => ({
  instrumentId,
  fundId: 'hgi',
  classId: 'hgi-c',
  date,
  value,
  exposure: 'propria',
  ...over,
});

describe('imóveis pela carteira (Real Estate Assets)', () => {
  const properties = [
    property('a', 'Bella Aurora 101', { registration: '29520' }),
    property('b', 'Bella Aurora 1403'),
    property('c', 'Bella Aurora 999'),
    property('d', 'Imóvel - Brookfield Towers', { development: null, registration: '1' }),
  ];
  const entries = [
    entry('a', '2024-06-28', 431_665.46),
    entry('a', '2026-07-03', 462_355.96),
    // Bella Aurora 1403: saiu da carteira em 30/12/2024 (a carteira do fundo vai até 03/07/2026).
    entry('b', '2024-06-28', 210_000),
    entry('b', '2024-12-30', 205_907.53),
    entry('d', '2017-06-05', 37_889_574, { fundId: 'btowers', classId: 'bt-c' }),
    entry('d', '2026-09-24', 101_200_000, { fundId: 'btowers', classId: 'bt-c' }),
  ];
  const latest = new Map([
    ['hgi-c', '2026-07-03'],
    ['bt-c', '2026-09-24'],
  ]);
  const view = buildRealEstateView(properties, entries, latest);
  const byName = new Map(view.rows.map((r) => [r.name, r]));

  it('o imóvel na última carteira está na carteira, com o valor e a variação desde a primeira', () => {
    const a = byName.get('Bella Aurora 101')!;
    expect(a).toMatchObject({
      situation: 'na_carteira',
      firstDate: '2024-06-28',
      lastDate: '2026-07-03',
      fundId: 'hgi',
    });
    expect(a.lastValue).toBeCloseTo(462_355.96, 2);
    expect(a.valueChange).toBeCloseTo(30_690.5, 2);
    expect(a.valueChangePct).toBeCloseTo(0.0711, 4);
  });

  it('o que não está na última carteira da classe saiu dela, e a data é a da última aparição', () => {
    const b = byName.get('Bella Aurora 1403')!;
    expect(b.situation).toBe('fora_da_carteira');
    expect(b.lastDate).toBe('2024-12-30');
  });

  it('o que nunca apareceu numa carteira não tem valor nem fundo', () => {
    expect(byName.get('Bella Aurora 999')).toMatchObject({
      situation: 'nunca_em_carteira',
      fundId: null,
      lastValue: null,
    });
  });

  it('o resumo conta por situação e soma só o que está na carteira (Brookfield + Bella 101)', () => {
    expect(view.summary).toMatchObject({
      properties: 4,
      inPortfolio: 2,
      outOfPortfolio: 1,
      neverInPortfolio: 1,
      withoutRegistration: 2,
    });
    expect(view.summary.value).toBeCloseTo(462_355.96 + 101_200_000, 2);
  });

  it('agrupa por empreendimento; o que não tem vai para "Sem empreendimento"', () => {
    const developments = new Map(view.developments.map((d) => [d.development, d]));
    expect(developments.get('Bella')).toMatchObject({ properties: 3, inPortfolio: 1 });
    expect(developments.get('Bella')!.value).toBeCloseTo(462_355.96, 2);
    expect(developments.get('Sem empreendimento')).toMatchObject({ properties: 1, inPortfolio: 1 });
  });

  it('a participação intra-fundo não entra nos totais', () => {
    const only = buildRealEstateView(
      [property('a', 'Bella Aurora 101')],
      [entry('a', '2026-07-03', 100, { exposure: 'intra_fundo' })],
      latest,
    );
    expect(only.rows[0].situation).toBe('nunca_em_carteira');
    expect(only.summary.value).toBe(0);
  });

  it('o mesmo imóvel em duas classes do fundo no último dia soma o valor', () => {
    const two = buildRealEstateView(
      [property('a', 'Bella Aurora 101')],
      [entry('a', '2026-07-03', 100), entry('a', '2026-07-03', 50, { classId: 'hgi-c' })],
      latest,
    );
    expect(two.rows[0].lastValue).toBe(150);
  });

  it('ordena por empreendimento e, dentro dele, pelo nome com os números em ordem natural', () => {
    const ordered = buildRealEstateView(
      [
        property('x', 'Bella Aurora 1403'),
        property('y', 'Bella Aurora 201'),
        property('z', 'Bella Aurora 101'),
      ],
      [],
      latest,
    );
    expect(ordered.rows.map((r) => r.name)).toEqual([
      'Bella Aurora 101',
      'Bella Aurora 201',
      'Bella Aurora 1403',
    ]);
  });
});
