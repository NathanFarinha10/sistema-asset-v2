import { describe, expect, it } from 'vitest';

import {
  cashExposure,
  projectMetrics,
  realizedIrr,
  type CapitalMovement,
} from '../../utils/exposure';
import { computeProjection, type ProjectionRow } from '../../utils/projection';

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
const month = (ref: string, before: number, after = before): ProjectionRow => ({
  month: ref,
  beforeFinancing: before,
  afterFinancing: after,
});

describe('convenção de sinal da exposição', () => {
  it('aporte deixa o acumulado negativo; distribuição traz de volta', () => {
    // Exposição de capital é dinheiro que saiu: no gráfico ela desce.
    const points = cashExposure([
      contribution('2024-01-01', 1000),
      contribution('2024-06-01', 500),
      distribution('2025-01-01', 400),
    ]);
    expect(points.map((p) => p.cumulative)).toEqual([-1000, -1500, -1100]);
    expect(points.map((p) => p.contribution)).toEqual([-1000, -500, 0]);
    expect(points.map((p) => p.distribution)).toEqual([0, 0, 400]);
  });

  it('devolvido tudo, o acumulado passa de zero', () => {
    const points = cashExposure([
      contribution('2024-01-01', 1000),
      distribution('2026-01-01', 1300),
    ]);
    expect(points[points.length - 1].cumulative).toBeCloseTo(300);
  });

  it('ordena pelo calendário, não pela ordem de entrada', () => {
    const points = cashExposure([
      distribution('2025-01-01', 400),
      contribution('2024-01-01', 1000),
    ]);
    expect(points.map((p) => p.date)).toEqual(['2024-01-01', '2025-01-01']);
  });
});

describe('TIR realizada', () => {
  it('usa o NAV como valor terminal no mês de referência', () => {
    const irr = realizedIrr([contribution('2024-01-01', 1000)], 1200, '2025-01-15');
    expect(irr).toBeCloseTo(0.2, 3); // 20% em doze meses
  });

  it('sem movimentos não há TIR', () => {
    expect(realizedIrr([], 500, '2025-01-01')).toBeNull();
  });

  it('não lê o relógio: a mesma entrada dá a mesma saída', () => {
    const flow = [contribution('2023-01-01', 1000)];
    expect(realizedIrr(flow, 1500, '2024-01-01')).toBe(realizedIrr(flow, 1500, '2024-01-01'));
  });
});

describe('métricas do projeto', () => {
  const projection = computeProjection([month('2025-01', -1000), month('2025-02', 1500)]);

  it('a planilha manda quando existe, e a fonte fica registrada', () => {
    const metrics = projectMetrics({
      movements: [],
      projection,
      navOverride: null,
      asOf: '2025-03-01',
    });
    expect(metrics.projectedProfit).toBeCloseTo(500);
    expect(metrics.peakExposure).toBeCloseTo(1000);
    expect(metrics.breakevenMonth).toBe('2025-02');
    expect(metrics.breakevenMonths).toBe(1);
    expect(metrics.source).toBe('spreadsheet');
  });

  it('o NAV marcado vence a estimativa do modelo', () => {
    const metrics = projectMetrics({
      movements: [contribution('2025-01-01', 800)],
      projection,
      navOverride: 950,
      asOf: '2025-03-01',
    });
    expect(metrics.navEstimate).toBeCloseTo(950);
    expect(metrics.netInvested).toBeCloseTo(800);
  });

  it('sem marcação, o NAV é o aportado líquido mais o resultado projetado', () => {
    const metrics = projectMetrics({
      movements: [contribution('2025-01-01', 800)],
      projection,
      navOverride: null,
      asOf: '2025-03-01',
    });
    expect(metrics.navEstimate).toBeCloseTo(800 + 500);
  });

  it('sem projeção não inventa número: nada de motor de premissas sobre molde', () => {
    const metrics = projectMetrics({
      movements: [contribution('2025-01-01', 800)],
      projection: null,
      navOverride: null,
      asOf: '2025-03-01',
    });
    expect(metrics.source).toBe('none');
    expect(metrics.projectedProfit).toBeNull();
    expect(metrics.projectedIrr).toBeNull();
    expect(metrics.peakExposure).toBeNull();
    expect(metrics.outstandingCapital).toBeNull();
    expect(metrics.navEstimate).toBeNull();
    expect(metrics.realizedIrr).toBeNull();
    // O que se sabe do que foi aportado continua valendo.
    expect(metrics.totalContributed).toBe(800);
  });

  it('projeção vazia conta como sem projeção', () => {
    const metrics = projectMetrics({
      movements: [],
      projection: computeProjection([]),
      navOverride: null,
      asOf: '2025-03-01',
    });
    expect(metrics.source).toBe('none');
  });
});
