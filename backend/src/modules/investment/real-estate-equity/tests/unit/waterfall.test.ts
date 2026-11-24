import { describe, expect, it } from 'vitest';

import {
  defaultWaterfall,
  runWaterfall,
  type IndexSeries,
  type IndexedTier,
  type WaterfallConfig,
} from '../../utils/waterfall';

const cfg = (over: Partial<WaterfallConfig> = {}): WaterfallConfig => ({
  ...defaultWaterfall(),
  enabled: true,
  ...over,
});

describe('waterfall europeu', () => {
  it('sem lucro, não há promote e o LP recebe só o capital de volta', () => {
    const r = runWaterfall(
      [
        { month: '2024-01', net: -1000 },
        { month: '2026-01', net: 1000 },
      ],
      cfg(),
    );
    expect(r.promoteTotal).toBeCloseTo(0, 2);
    expect(r.lp.profit).toBeCloseTo(0, 2);
    expect(r.totalContributions).toBeCloseTo(1000, 2);
    expect(r.totalDistributions).toBeCloseTo(1000, 2);
  });

  it('o promote é 20% do lucro quando o retorno supera o preferred', () => {
    // 1000 investido, 3000 devolvido em 5 anos: TIR muito acima do preferred de 8%, e a faixa
    // final (promote de 20%) captura a maior parte do excedente.
    const r = runWaterfall(
      [
        { month: '2020-01', net: -1000 },
        { month: '2025-01', net: 3000 },
      ],
      cfg({
        preferredReturnPct: 8,
        catchUp: true,
        catchUpPct: 100,
        tiers: [{ upToIrrPct: null, promotePct: 20 }],
      }),
    );
    const profit = r.totalDistributions - r.totalContributions;
    // Com catch-up cheio o GP fica com 20% do lucro total.
    expect(Math.abs(r.promoteTotal - profit * 0.2)).toBeLessThanOrEqual(1);
  });

  it('capital e distribuições fecham com o fluxo informado', () => {
    const r = runWaterfall(
      [
        { month: '2020-01', net: -500 },
        { month: '2020-07', net: -500 },
        { month: '2023-01', net: 600 },
        { month: '2025-01', net: 1800 },
      ],
      cfg(),
    );
    expect(r.totalContributions).toBeCloseTo(1000, 2);
    expect(r.totalDistributions).toBeCloseTo(2400, 2);
    // Nada some na cascata: o que entrou para os sócios é o que saiu do veículo.
    expect(Math.abs(r.lp.distributions + r.gp.distributions - r.totalDistributions)).toBeLessThan(
      0.05,
    );
  });

  it('a divisão de capital respeita lpCapitalPct e gpCapitalPct', () => {
    const r = runWaterfall(
      [
        { month: '2020-01', net: -1000 },
        { month: '2025-01', net: 2000 },
      ],
      cfg({ lpCapitalPct: 70, gpCapitalPct: 30 }),
    );
    expect(r.lp.capital).toBeCloseTo(700, 2);
    expect(r.gp.capital).toBeCloseTo(300, 2);
  });

  it('desabilitado não é aplicável e não produz número', () => {
    const r = runWaterfall(
      [
        { month: '2020-01', net: -1000 },
        { month: '2025-01', net: 2000 },
      ],
      cfg({ enabled: false }),
    );
    expect(r.applicable).toBe(false);
    expect(r.promoteTotal).toBe(0);
    expect(r.dealIrr).toBeNull();
  });

  it('sem distribuição alguma o promote é zero', () => {
    const r = runWaterfall([{ month: '2020-01', net: -1000 }], cfg());
    expect(r.promoteTotal).toBeCloseTo(0, 2);
    expect(r.totalDistributions).toBeCloseTo(0, 2);
  });

  it('aceita o mês com dia, como o fluxo datado do sistema anterior', () => {
    const withDay = runWaterfall(
      [
        { month: '2020-01-15', net: -1000 },
        { month: '2025-01-15', net: 3000 },
      ],
      cfg(),
    );
    const withoutDay = runWaterfall(
      [
        { month: '2020-01', net: -1000 },
        { month: '2025-01', net: 3000 },
      ],
      cfg(),
    );
    expect(withDay.promoteTotal).toBeCloseTo(withoutDay.promoteTotal, 4);
  });
});

describe('waterfall indexada (padrão SCP/SPE)', () => {
  const indexed = (over: Partial<IndexedTier> = {}) =>
    cfg({
      model: 'indexed_balance',
      indexedTiers: [
        {
          label: 'Retorno Alvo I',
          indexCode: null,
          interestRatePct: 12,
          performancePct: 20,
          projectedIndexPct: 0,
          ...over,
        },
      ],
    });

  it('o saldo corrigido a 12% a.a. exige 112 para zerar em 12 meses', () => {
    // Aporte de 100 em jan/2024, devolução em jan/2025. Sem índice, só juros.
    const r = runWaterfall(
      [
        { month: '2024-01', net: -100 },
        { month: '2025-01', net: 112 },
      ],
      indexed(),
    );
    const tier = r.indexedTiers[0];
    expect(Math.abs(tier.finalBalance)).toBeLessThanOrEqual(0.5); // 112 zera o saldo alvo
    expect(Math.abs(tier.performance)).toBeLessThanOrEqual(0.5); // sem excedente, sem performance
  });

  it('o excedente acima do alvo é dividido pela taxa de performance', () => {
    const r = runWaterfall(
      [
        { month: '2024-01', net: -100 },
        { month: '2025-01', net: 212 },
      ],
      indexed(),
    );
    // 212 − 112 de alvo = 100 de excedente; 20% vão para o gestor.
    expect(Math.abs(r.indexedTiers[0].performance - 20)).toBeLessThanOrEqual(0.5);
  });

  it('alvo não atingido não gera performance', () => {
    const r = runWaterfall(
      [
        { month: '2024-01', net: -100 },
        { month: '2025-01', net: 50 },
      ],
      indexed(),
    );
    expect(r.indexedTiers[0].performance).toBeCloseTo(0);
    expect(r.indexedTiers[0].hurdleReachedMonth).toBeNull();
  });

  it('o índice projetado eleva o alvo e reduz a performance', () => {
    const flow = [
      { month: '2024-01', net: -100 },
      { month: '2025-01', net: 212 },
    ];
    const without = runWaterfall(flow, indexed({ indexCode: 'IPCA', projectedIndexPct: 0 }));
    const withIndex = runWaterfall(flow, indexed({ indexCode: 'IPCA', projectedIndexPct: 8 }));
    // Corrigir o saldo por um índice maior deixa menos excedente para dividir.
    expect(withIndex.indexedTiers[0].performance).toBeLessThan(without.indexedTiers[0].performance);
  });

  it('sem código de índice a premissa projetada é ignorada (só juros)', () => {
    const flow = [
      { month: '2024-01', net: -100 },
      { month: '2025-01', net: 212 },
    ];
    const a = runWaterfall(flow, indexed({ indexCode: null, projectedIndexPct: 0 }));
    const b = runWaterfall(flow, indexed({ indexCode: null, projectedIndexPct: 30 }));
    expect(a.indexedTiers[0].performance).toBeCloseTo(b.indexedTiers[0].performance, 3);
    expect(a.indexedTiers[0].correctionTotal).toBeCloseTo(0);
  });

  it('usa o índice realizado quando existe e a premissa quando não existe', () => {
    const series: IndexSeries = { IPCA: { '2024-02': 0.5, '2024-03': 0.4 } };
    const r = runWaterfall(
      [
        { month: '2024-01', net: -100 },
        { month: '2025-01', net: 200 },
      ],
      indexed({ indexCode: 'IPCA', projectedIndexPct: 6 }),
      series,
    );
    const tier = r.indexedTiers[0];
    expect(tier.monthsWithActualIndex).toBe(2); // dois meses têm índice publicado
    expect(tier.monthsWithProjectedIndex).toBeGreaterThan(0); // o resto usa a premissa
    expect(tier.monthsWithActualIndex + tier.monthsWithProjectedIndex).toBe(12);
  });

  it('gatilhos sucessivos operam em cascata', () => {
    const r = runWaterfall(
      [
        { month: '2024-01', net: -100 },
        { month: '2025-01', net: 300 },
      ],
      cfg({
        model: 'indexed_balance',
        indexedTiers: [
          {
            label: 'Alvo I',
            indexCode: null,
            interestRatePct: 12,
            performancePct: 20,
            projectedIndexPct: 0,
          },
          {
            label: 'Alvo II',
            indexCode: null,
            interestRatePct: 20,
            performancePct: 30,
            projectedIndexPct: 0,
          },
        ],
      }),
    );
    expect(r.indexedTiers).toHaveLength(2);
    expect(r.indexedTiers[0].performance).toBeGreaterThan(0); // o primeiro gatilho foi atingido
    // O promote total é a soma dos gatilhos: nada é contado duas vezes.
    expect(r.promoteTotal).toBeCloseTo(
      r.indexedTiers.reduce((acc, t) => acc + t.performance, 0),
      2,
    );
  });

  it('correção e juros acumulados são reportados à parte, com sinal negativo', () => {
    const r = runWaterfall(
      [
        { month: '2024-01', net: -100 },
        { month: '2025-01', net: 300 },
      ],
      indexed({ indexCode: 'IPCA', projectedIndexPct: 6 }),
    );
    const tier = r.indexedTiers[0];
    // Correção e juros aprofundam o saldo devedor do investidor, que já é negativo enquanto há
    // capital a devolver.
    expect(tier.interestTotal).toBeLessThan(0);
    expect(tier.correctionTotal).toBeLessThan(0);
    expect(Math.abs(tier.interestTotal)).toBeGreaterThan(Math.abs(tier.correctionTotal));
  });
});
