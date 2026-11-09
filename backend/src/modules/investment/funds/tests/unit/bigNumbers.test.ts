import { describe, expect, it } from 'vitest';

import {
  aumChange,
  bucketize,
  fundManagers,
  fundTypeLabel,
  grossAumAt,
  latestByClass,
  MANAGER_NOT_INFORMED,
  managementRevenue,
  managerOptions,
  monthlyNetFlows,
  quotaEvents,
  type FlowPoint,
} from '../../utils/bigNumbers';

// Portados de `receita-gestao.test.ts` (12) e `gestoras.test.ts` (10 dos 11; o do filtro está
// em houseSchemas.test.ts) do pacote dashboard-geral, e de `eventos-de-cota.test.ts` (6
// dos 7; o do ajuste de cota não se aplica) do pacote carteiras-reconstrucao.

describe('carteira vigente e AUM bruto', () => {
  const pts = [
    { fundId: 'F', classId: 'MZ', date: '2026-09-20', netAssets: 100 },
    { fundId: 'F', classId: 'MZ', date: '2026-09-28', netAssets: 110 },
    { fundId: 'F', classId: 'SUB', date: '2026-09-25', netAssets: 50 },
    { fundId: 'G', classId: 'U', date: '2026-07-03', netAssets: 30 },
  ];

  it('é por classe, não por fundo: a classe irmã não some', () => {
    expect(
      latestByClass(pts, '2026-09-28')
        .map((p) => p.classId)
        .sort(),
    ).toEqual(['MZ', 'SUB', 'U']);
  });

  it('soma a mais recente de cada classe até a data, inclusive a parada (sem corte)', () => {
    expect(grossAumAt(pts, '2026-09-28', '2026-07-03')).toBe(110 + 50 + 30);
    expect(grossAumAt(pts, '2026-09-24', '2026-07-03')).toBe(100 + 30);
  });

  it('a variação é contra o AUM da data de comparação; sem ele, nula', () => {
    expect(aumChange(110, 100)).toEqual({ previous: 100, change: 10, pct: expect.closeTo(10, 6) });
    expect(aumChange(110, null)).toEqual({ previous: null, change: null, pct: null });
  });

  it('antes da primeira carteira da base não há AUM', () => {
    expect(grossAumAt(pts, '2026-06-30', '2026-07-03')).toBeNull();
  });
});

describe('quebras', () => {
  it('agrupa, ordena por valor e dá o %', () => {
    const b = bucketize([
      { key: 'a', label: 'A', value: 10 },
      { key: 'b', label: 'B', value: 30 },
      { key: 'a', label: 'A', value: 10 },
    ]);
    expect(b.map((x) => [x.key, x.value, x.count, x.pct])).toEqual([
      ['b', 30, 1, 60],
      ['a', 20, 2, 40],
    ]);
  });

  it('o tipo 431 não tem rótulo conhecido e aparece como código (armadilha 7)', () => {
    expect(fundTypeLabel('1353')).toBe('FII (1353)');
    expect(fundTypeLabel('431')).toBe('Tipo 431');
    expect(fundTypeLabel(null)).toBe('Sem tipo informado');
  });
});

describe('receita de gestão estimada', () => {
  it('soma PL × taxa de cada classe', () => {
    const r = managementRevenue([
      { netAssets: 100_000_000, feePct: 1 },
      { netAssets: 50_000_000, feePct: 2 },
      { netAssets: 10_000_000, feePct: 0.5 },
    ]);
    expect(r.annual).toBe(1_000_000 + 1_000_000 + 50_000);
    expect(r.aumWithFee).toBe(160_000_000);
  });

  it('PL sem taxa cadastrada fica declarado, não vira receita zero', () => {
    const r = managementRevenue([
      { netAssets: 100, feePct: 1 },
      { netAssets: 300, feePct: null },
    ]);
    expect(r.aumWithoutFee).toBe(300);
    expect(r.aumWithFee).toBe(100);
    expect(r.averageFeePct).toBe(1);
    expect(r.coveragePct).toBe(25);
  });

  it('sem nenhuma taxa, a taxa média é nula', () => {
    const r = managementRevenue([{ netAssets: 100, feePct: null }]);
    expect(r.annual).toBe(0);
    expect(r.averageFeePct).toBeNull();
  });
});

const pt = (
  date: string,
  quotaCount: number | null,
  quotaValue: number | null,
  over: Partial<FlowPoint> = {},
): FlowPoint => ({
  fundId: 'F',
  classId: 'F|',
  date,
  source: 'xml_anbima',
  quotaValue,
  quotaCount,
  ...over,
});

const month = (r: ReturnType<typeof monthlyNetFlows>, m: string) => r.find((x) => x.month === m);

describe('captação líquida mensal', () => {
  it('variação de quantidade × cota do dia, separando entrada e saída', () => {
    const r = monthlyNetFlows(
      [pt('2026-01-10', 1000, 10), pt('2026-01-20', 1100, 10), pt('2026-02-05', 1050, 12)],
      '2026-01-01',
      '2026-02-28',
    );
    expect(month(r, '2026-01')).toEqual({
      month: '2026-01',
      inflows: 1000,
      outflows: 0,
      net: 1000,
    });
    expect(month(r, '2026-02')).toEqual({
      month: '2026-02',
      inflows: 0,
      outflows: -600,
      net: -600,
    });
  });

  it('rendimento e amortização não são captação: a quantidade fica parada', () => {
    const r = monthlyNetFlows(
      [pt('2026-01-10', 1000, 10), pt('2026-01-11', 1000, 8)],
      '2026-01-01',
      '2026-01-31',
    );
    expect(month(r, '2026-01')?.net).toBe(0);
  });

  it('a primeira carteira da classe é o começo da base, não emissão', () => {
    const r = monthlyNetFlows([pt('2026-01-10', 1000, 10)], '2026-01-01', '2026-01-31');
    expect(month(r, '2026-01')?.inflows).toBe(0);
  });

  it('grupamento não vira resgate', () => {
    const r = monthlyNetFlows(
      [pt('2026-01-10', 20_000, 5), pt('2026-01-11', 1_000, 100)],
      '2026-01-01',
      '2026-01-31',
    );
    expect(month(r, '2026-01')?.outflows).toBe(0);
  });

  it('troca de origem memória/XML não é fluxo', () => {
    const r = monthlyNetFlows(
      [
        pt('2026-01-10', 58_633, 100, { source: 'memoria_de_calculo' }),
        pt('2026-01-11', 58_851, 100),
      ],
      '2026-01-01',
      '2026-01-31',
    );
    expect(month(r, '2026-01')?.inflows).toBe(0);
  });

  it('resgate total usa a cota da véspera', () => {
    const r = monthlyNetFlows(
      [pt('2026-01-10', 1000, 10), pt('2026-01-11', 0, null)],
      '2026-01-01',
      '2026-01-31',
    );
    expect(month(r, '2026-01')?.outflows).toBe(-10_000);
  });

  it('migração entre classes do mesmo fundo se anula (Mezanino I para Senior V)', () => {
    const r = monthlyNetFlows(
      [
        pt('2026-07-09', 873_220, 119.02, { classId: 'F|MZ' }),
        pt('2026-07-10', 329_697.17, 119.11, { classId: 'F|MZ' }),
        pt('2026-07-10', 647_367.17, 100, { classId: 'F|SR5' }),
      ],
      '2026-07-01',
      '2026-07-31',
    );
    const jul = month(r, '2026-07');
    expect(Math.abs(jul?.net ?? 0)).toBeLessThan(0.01 * 64_736_717);
    expect(jul?.outflows ?? 0).toBeGreaterThan(-1_000_000);
  });

  it('classe nova de um fundo existente é emissão; a de um fundo novo é começo da base', () => {
    const r = monthlyNetFlows(
      [
        pt('2026-01-10', 1000, 10, { classId: 'F|A' }),
        pt('2026-01-20', 500, 10, { classId: 'F|B' }),
        pt('2026-01-20', 900, 10, { fundId: 'G', classId: 'G|' }),
      ],
      '2026-01-01',
      '2026-01-31',
    );
    expect(month(r, '2026-01')?.inflows).toBe(5000);
  });

  it('devolve todos os meses da janela, inclusive os sem movimento, e ignora o que está fora', () => {
    const r = monthlyNetFlows(
      [pt('2025-12-30', 1000, 10), pt('2025-12-31', 2000, 10), pt('2026-03-02', 2100, 10)],
      '2026-01-01',
      '2026-03-31',
    );
    expect(r.map((m) => m.month)).toEqual(['2026-01', '2026-02', '2026-03']);
    expect(month(r, '2026-01')?.inflows).toBe(0);
    expect(month(r, '2026-03')?.inflows).toBe(1000);
  });
});

describe('eventos de cota', () => {
  const p = (date: string, quotaValue: number, quotaCount: number | null) => ({
    date,
    quotaValue,
    quotaCount,
  });
  const btowers = () => [
    p('2020-12-28', 5.3198, 16_185_394),
    p('2020-12-29', 5.3212, 16_185_394),
    p('2020-12-30', 106.4399, 809_270),
    p('2020-12-31', 106.4613, 809_270),
  ];

  it('grupamento: a cota sobe pelo fator que a quantidade cai, com o PL parado', () => {
    const ev = quotaEvents(btowers());
    expect(ev).toHaveLength(1);
    expect(ev[0].date).toBe('2020-12-30');
    expect(Math.abs(ev[0].factor - 20)).toBeLessThan(0.001);
  });

  it('desdobramento é o mesmo evento ao contrário', () => {
    const ev = quotaEvents([p('2021-01-04', 100, 1000), p('2021-01-05', 25.01, 4000)]);
    expect(ev).toHaveLength(1);
    expect(ev[0].factor).toBe(0.25);
  });

  it('emissão não é evento: a quantidade sobe com a cota parada', () => {
    expect(
      quotaEvents([p('2020-11-27', 5.3178, 8_628_009), p('2020-11-30', 5.3159, 16_185_394)]),
    ).toEqual([]);
  });

  it('reavaliação não é evento: a cota sobe com a quantidade parada', () => {
    expect(
      quotaEvents([p('2018-06-28', 4.1642, 8_625_376), p('2018-06-29', 4.8936, 8_625_376)]),
    ).toEqual([]);
  });

  it('salto de cota e de quantidade que não se compensam não é evento', () => {
    expect(
      quotaEvents([p('2014-11-21', 0.7974, 323_185), p('2017-06-05', 4.5591, 8_364_984)]),
    ).toEqual([]);
  });

  it('sem quantidade não há como reconhecer evento; a ordem da série não importa', () => {
    expect(quotaEvents([p('2020-12-29', 5.3212, null), p('2020-12-30', 106.4399, null)])).toEqual(
      [],
    );
    expect(quotaEvents([...btowers()].reverse())).toHaveLength(1);
  });
});

const ASSET = '45036300000169';
const GESTAO = '08647754000140';
const s = (
  fundId: string,
  date: string,
  managerCnpj: string | null,
  managerName: string | null,
) => ({
  fundId,
  date,
  managerCnpj,
  managerName,
});

describe('gestora de cada fundo', () => {
  it('o CNPJ identifica; o rótulo é o nome mais completo que apareceu', () => {
    const m = fundManagers([
      s('DAMA', '2026-09-24', GESTAO, 'HIGH GESTAO E INVESTIMENTOS LTDA'),
      s('HGI', '2026-07-03', GESTAO, 'HIGH GESTAO'),
    ]);
    expect(m.get('HGI')?.key).toBe(GESTAO);
    expect(m.get('HGI')?.label).toBe('HIGH GESTAO E INVESTIMENTOS LTDA');
  });

  it('vale a carteira mais recente que traz o CNPJ, não a mais antiga', () => {
    const m = fundManagers([
      s('F', '2024-01-01', GESTAO, 'HIGH GESTAO'),
      s('F', '2026-01-01', ASSET, 'HIGH ASSET'),
      s('F', '2026-06-01', null, null),
    ]);
    expect(m.get('F')?.key).toBe(ASSET);
    expect(m.get('F')?.byName).toBe(false);
  });

  it('sem CNPJ, o nome que casa com uma gestora só entra nela, marcado', () => {
    const m = fundManagers([
      s('MULTI', '2026-09-23', null, 'High Asset Management'),
      s('HIGH', '2026-09-23', ASSET, 'HIGH ASSET'),
      s('DAMA', '2026-09-24', GESTAO, 'HIGH GESTAO E INVESTIMENTOS LTDA'),
    ]);
    expect(m.get('MULTI')).toEqual({ key: ASSET, label: 'HIGH ASSET', cnpj: ASSET, byName: true });
  });

  it('nome que casa com duas gestoras não é palpite: vai para não informada', () => {
    const m = fundManagers([
      s('X', '2026-09-23', null, 'HIGH'),
      s('A', '2026-09-23', ASSET, 'HIGH ASSET'),
      s('B', '2026-09-23', GESTAO, 'HIGH GESTAO'),
    ]);
    expect(m.get('X')?.key).toBe(MANAGER_NOT_INFORMED);
  });

  it("prefixo é por palavra: 'HIGH ASSETS' não é 'HIGH ASSET'", () => {
    const m = fundManagers([
      s('X', '2026-09-23', null, 'HIGH ASSETS'),
      s('A', '2026-09-23', ASSET, 'HIGH ASSET'),
    ]);
    expect(m.get('X')?.key).toBe(MANAGER_NOT_INFORMED);
  });

  it('o cadastro resolve o fundo cujo arquivo não declara gestora (BTowers)', () => {
    const m = fundManagers(
      [
        s('BTOWERS', '2026-09-24', null, null),
        s('DAMA', '2026-09-24', GESTAO, 'HIGH GESTAO E INVESTIMENTOS LTDA'),
      ],
      new Map([['BTOWERS', { managerCnpj: GESTAO, managerName: 'HIGH GESTAO' }]]),
    );
    expect(m.get('BTOWERS')?.key).toBe(GESTAO);
    expect(m.get('BTOWERS')?.label).toBe('HIGH GESTAO E INVESTIMENTOS LTDA');
  });

  it('CNPJ do cadastro vale sobre o da carteira', () => {
    const m = fundManagers(
      [s('F', '2026-09-24', ASSET, 'HIGH ASSET')],
      new Map([['F', { managerCnpj: GESTAO, managerName: null }]]),
    );
    expect(m.get('F')?.key).toBe(GESTAO);
  });

  it('nome solto no cadastro não passa por cima de um CNPJ que a carteira traz', () => {
    const m = fundManagers(
      [s('F', '2026-09-24', ASSET, 'HIGH ASSET'), s('G', '2026-09-24', GESTAO, 'HIGH GESTAO')],
      new Map([['F', { managerCnpj: null, managerName: 'HIGH GESTAO' }]]),
    );
    expect(m.get('F')?.key).toBe(ASSET);
  });

  it('fundo sem gestora em carteira nenhuma vai para não informada', () => {
    expect(fundManagers([s('BTOWERS', '2026-09-24', null, null)]).get('BTOWERS')?.key).toBe(
      MANAGER_NOT_INFORMED,
    );
  });

  it('opções: fundo contado uma vez com várias classes, AUM somado, não informada por último', () => {
    const m = fundManagers([
      s('HIGH', '2026-09-23', ASSET, 'HIGH ASSET'),
      s('DAMA', '2026-09-24', GESTAO, 'HIGH GESTAO'),
      s('BTOWERS', '2026-09-24', null, null),
    ]);
    const o = managerOptions(
      [
        { fundId: 'BTOWERS', fundName: 'FII BTowers', netAssets: 500 },
        { fundId: 'HIGH', fundName: 'FII HIGH', netAssets: 100 },
        { fundId: 'HIGH', fundName: 'FII HIGH', netAssets: 50 },
        { fundId: 'DAMA', fundName: 'DAMA', netAssets: 40 },
      ],
      m,
    );
    expect(o.map((x) => x.key)).toEqual([ASSET, GESTAO, MANAGER_NOT_INFORMED]);
    expect(o[0].fundCount).toBe(1);
    expect(o[0].aum).toBe(150);
  });
});
