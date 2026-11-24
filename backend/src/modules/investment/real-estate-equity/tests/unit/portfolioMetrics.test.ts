import { describe, expect, it } from 'vitest';

import type { CapitalMovement } from '../../utils/exposure';
import { IRR_REPORT_CEILING } from '../../utils/irr';
import { computePortfolioMetrics } from '../../utils/portfolioMetrics';

const contribution = (date: string, value: number): CapitalMovement => ({
  date,
  kind: 'contribution',
  value,
});
const distribution = (date: string, value: number): CapitalMovement => ({
  date,
  kind: 'distribution',
  value,
});
const AS_OF = '2026-11-24';

describe('métricas de portfólio PE', () => {
  it('o TVPI é exatamente DPI + RVPI, e o MOIC é o mesmo número', () => {
    const { metrics } = computePortfolioMetrics(
      [
        {
          movements: [contribution('2022-01-01', 1000), distribution('2023-06-01', 400)],
          nav: 900,
          vintage: 2022,
        },
        { movements: [contribution('2023-01-01', 500)], nav: 700, vintage: 2023 },
      ],
      AS_OF,
    );
    expect(metrics.tvpi).toBeCloseTo((metrics.dpi as number) + (metrics.rvpi as number));
    expect(metrics.moic).toBe(metrics.tvpi);
  });

  it('DPI e RVPI batem com as definições', () => {
    const { metrics } = computePortfolioMetrics(
      [
        {
          movements: [contribution('2022-01-01', 1000), distribution('2023-06-01', 400)],
          nav: 900,
          vintage: 2022,
        },
      ],
      AS_OF,
    );
    expect(metrics.paidIn).toBe(1000);
    expect(metrics.distributions).toBe(400);
    expect(metrics.nav).toBe(900);
    expect(metrics.dpi).toBeCloseTo(0.4);
    expect(metrics.rvpi).toBeCloseTo(0.9);
    expect(metrics.tvpi).toBeCloseTo(1.3);
  });

  it('fundo ainda sem distribuição tem DPI zero e TVPI = RVPI', () => {
    const { metrics } = computePortfolioMetrics(
      [{ movements: [contribution('2024-01-01', 500)], nav: 600, vintage: 2024 }],
      AS_OF,
    );
    expect(metrics.dpi).toBe(0);
    expect(metrics.tvpi).toBeCloseTo(metrics.rvpi as number);
    expect(metrics.tvpi).toBeCloseTo(1.2);
  });

  it('sem aportes as razões são nulas: não há capital sobre o que dividir', () => {
    const { metrics } = computePortfolioMetrics([{ movements: [], nav: 0, vintage: 2024 }], AS_OF);
    expect(metrics.dpi).toBeNull();
    expect(metrics.rvpi).toBeNull();
    expect(metrics.tvpi).toBeNull();
    expect(metrics.pooledIrr).toBeNull();
  });

  it('a curva J começa negativa e vira positiva com as distribuições', () => {
    const { jCurve } = computePortfolioMetrics(
      [
        {
          movements: [contribution('2022-01-01', 1000), distribution('2024-01-01', 1500)],
          nav: 0,
          vintage: 2022,
        },
      ],
      AS_OF,
    );
    expect(jCurve[0].cumulativeNet).toBeLessThan(0); // o primeiro ponto é o aporte
    expect(jCurve[jCurve.length - 1].cumulativeNet).toBeCloseTo(500);
  });

  it('o NAV entra como último ponto da curva J, na data de referência', () => {
    const { jCurve } = computePortfolioMetrics(
      [{ movements: [contribution('2022-01-01', 1000)], nav: 1200, vintage: 2022 }],
      AS_OF,
    );
    expect(jCurve[jCurve.length - 1]).toMatchObject({ date: AS_OF, cumulativeNet: 200 });
  });

  it('as safras separam os deals por vintage', () => {
    const { byVintage } = computePortfolioMetrics(
      [
        { movements: [contribution('2022-01-01', 1000)], nav: 1100, vintage: 2022 },
        { movements: [contribution('2023-01-01', 500)], nav: 550, vintage: 2023 },
        { movements: [contribution('2023-05-01', 300)], nav: 330, vintage: 2023 },
      ],
      AS_OF,
    );
    const cohort2023 = byVintage.find((v) => v.vintage === 2023);
    expect(cohort2023?.count).toBe(2);
    expect(cohort2023?.paidIn).toBe(800);
  });

  it('a TIR agregada é positiva quando o portfólio valorizou', () => {
    const { metrics } = computePortfolioMetrics(
      [
        {
          movements: [contribution('2020-01-01', 1000), distribution('2024-01-01', 2000)],
          nav: 0,
          vintage: 2020,
        },
      ],
      AS_OF,
    );
    expect(metrics.pooledIrr).toBeGreaterThan(0);
  });

  it('meses vazios no início não mudam a TIR', () => {
    // Regressão real: a planilha trazia, em cada projeto, uma linha-modelo de 2004 com valor de
    // centésimo de centavo. Ela não altera a raiz, mas dividia o VPL por (1+r)^230, e a tela
    // mostrava 409.500% a.a.
    const flow = [contribution('2023-01-01', 1_000_000), distribution('2024-01-01', 2_000_000)];
    const clean = computePortfolioMetrics([{ movements: flow, nav: 0, vintage: 2023 }], AS_OF);
    const noisy = computePortfolioMetrics(
      [{ movements: [distribution('2004-02-01', 0.001), ...flow], nav: 0, vintage: 2023 }],
      AS_OF,
    );
    expect(noisy.metrics.pooledIrr).toBeCloseTo(clean.metrics.pooledIrr as number, 6);
  });

  it('TIR fora de escala não é reportada como se fosse calculada', () => {
    // Mil vezes o capital em um mês não é TIR, é denominador minúsculo.
    const { metrics } = computePortfolioMetrics(
      [
        {
          movements: [contribution('2023-01-01', 1), distribution('2023-02-01', 1000)],
          nav: 0,
          vintage: 2023,
        },
      ],
      AS_OF,
    );
    expect(metrics.pooledIrr).toBeNull();
  });

  it('TIR plausivelmente alta continua sendo reportada', () => {
    // Dobrar o capital em um ano é ~100% a.a.: alto, mas real.
    const { metrics } = computePortfolioMetrics(
      [
        {
          movements: [contribution('2023-01-01', 1_000_000), distribution('2024-01-01', 2_000_000)],
          nav: 0,
          vintage: 2023,
        },
      ],
      AS_OF,
    );
    expect(metrics.pooledIrr as number).toBeGreaterThan(0.8);
    expect(metrics.pooledIrr as number).toBeLessThan(1.3);
  });

  it('a safra de capital minúsculo não reporta TIR absurda (a safra 2026 do sistema anterior)', () => {
    // O sistema anterior mostrava TIR de 16.781,8% e TVPI de 30,4x para R$ 144.872,50 de capital
    // chamado e um NAV cheio. O teto de reporte (1.000% a.a.) segura o que não é informação.
    const { byVintage } = computePortfolioMetrics(
      [{ movements: [contribution('2026-02-01', 144_872.5)], nav: 4_400_000, vintage: 2026 }],
      AS_OF,
    );
    expect(byVintage[0].irr).toBeNull();
    expect(byVintage[0].tvpi).toBeGreaterThan(30); // o múltiplo segue visível: é conta, não TIR
    expect(IRR_REPORT_CEILING).toBe(10);
  });
});
