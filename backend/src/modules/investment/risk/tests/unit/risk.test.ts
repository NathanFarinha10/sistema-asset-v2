import { describe, expect, it } from 'vitest';

import { businessDaysBetween } from '@shared/domain/calendar';
import type { CompliancePosition } from '@shared/domain/portfolioPositions';

import {
  applyStress,
  concentration,
  groupExposure,
  hhi,
  marketRisk,
  quantile,
  windowReturns,
  type SeriesPoint,
  type StressPosition,
} from '../../utils/risk';

/** Uma série em dias úteis a partir de `start`, com os retornos dados. */
function series(start: string, returns: number[]): SeriesPoint[] {
  const points: SeriesPoint[] = [{ date: start, quotaValue: 100 }];
  let date = start;
  let value = 100;
  for (const r of returns) {
    do {
      const d = new Date(`${date}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 1);
      date = d.toISOString().slice(0, 10);
    } while (businessDaysBetween(points[points.length - 1].date, date) === 0);
    value *= 1 + r;
    points.push({ date, quotaValue: value });
  }
  return points;
}

describe('janela de retornos', () => {
  it('só entram os últimos 252 dias úteis até a data', () => {
    const s = series(
      '2024-01-02',
      Array.from({ length: 400 }, () => 0.001),
    );
    const w = windowReturns(s, s[s.length - 1].date, businessDaysBetween);
    expect(w.returns).toHaveLength(252);
    expect(businessDaysBetween(w.from as string, w.to as string)).toBe(252);
  });

  it('o retorno que atravessa uma lacuna de mais de 5 dias úteis fica de fora', () => {
    const s: SeriesPoint[] = [
      { date: '2026-09-01', quotaValue: 100 },
      { date: '2026-09-02', quotaValue: 101 },
      { date: '2026-09-21', quotaValue: 150 },
      { date: '2026-09-22', quotaValue: 151.5 },
    ];
    const w = windowReturns(s, '2026-09-22', businessDaysBetween);
    expect(w.skippedGaps).toBe(1);
    expect(w.returns.map((r) => r.date)).toEqual(['2026-09-02', '2026-09-22']);
    expect(w.returns[1].value).toBeCloseTo(0.01, 10);
  });

  it('cota depois da data não entra', () => {
    const s: SeriesPoint[] = [
      { date: '2026-09-01', quotaValue: 100 },
      { date: '2026-09-02', quotaValue: 101 },
      { date: '2026-09-03', quotaValue: 50 },
    ];
    expect(windowReturns(s, '2026-09-02', businessDaysBetween).returns).toHaveLength(1);
  });
});

describe('estatísticas de mercado (computeMarket)', () => {
  it('quantil com interpolação linear', () => {
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(quantile([1, 2, 3, 4, 5], 0.1)).toBeCloseTo(1.4, 10);
    expect(quantile([], 0.5)).toBe(0);
  });

  it('com menos de 60 observações não se calcula', () => {
    const s = series(
      '2026-01-02',
      Array.from({ length: 59 }, () => 0.001),
    );
    const m = marketRisk(windowReturns(s, '2026-12-31', businessDaysBetween), 1000);
    expect(m.applicable).toBe(false);
    expect(m.observations).toBe(59);
  });

  it('volatilidade amostral × √252, VaR, CVaR e pior dia', () => {
    // 100 retornos: 95 de +0,1% e 5 de −2%.
    const returns = [
      ...Array.from({ length: 95 }, () => 0.001),
      ...Array.from({ length: 5 }, () => -0.02),
    ];
    const s = series('2026-01-02', returns);
    const m = marketRisk(windowReturns(s, '2026-12-31', businessDaysBetween), 1_000_000);
    const mean = returns.reduce((a, b) => a + b, 0) / 100;
    const sd = Math.sqrt(returns.reduce((a, r) => a + (r - mean) ** 2, 0) / 99);
    expect(m.applicable).toBe(true);
    expect(m.dailyVol).toBeCloseTo(sd, 10);
    expect(m.annualVol).toBeCloseTo(sd * Math.sqrt(252), 10);
    expect(m.varParam95).toBeCloseTo(1.645 * sd, 10);
    expect(m.varParam99).toBeCloseTo(2.326 * sd, 10);
    // Quantil de 5% sobre 100 pontos: índice 4,95, entre −2% e +0,1%.
    expect(m.varHist95).toBeCloseTo(0.02 - 0.95 * 0.021, 10);
    expect(m.varHist99).toBeCloseTo(0.02, 10);
    expect(m.cvar95).toBeCloseTo(0.02, 10);
    expect(m.varHist95Brl).toBeCloseTo(m.varHist95 * 1_000_000, 4);
    expect(m.worstDay?.value).toBeCloseTo(-0.02, 10);
  });

  it('drawdown máximo dentro da janela', () => {
    const returns = [0.1, -0.5, 0.2, ...Array.from({ length: 60 }, () => 0)];
    const m = marketRisk(
      windowReturns(series('2026-01-02', returns), '2026-12-31', businessDaysBetween),
      1,
    );
    expect(m.maxDrawdown).toBeCloseTo(-0.5, 10);
  });

  it('série só de alta: VaR com piso zero e sem pior dia', () => {
    const s = series(
      '2026-01-02',
      Array.from({ length: 80 }, (_, i) => 0.001 + i * 0.00001),
    );
    const m = marketRisk(windowReturns(s, '2026-12-31', businessDaysBetween), 1);
    expect(m.varHist95).toBe(0);
    expect(m.worstDay).toBeNull();
  });
});

describe('concentração (computeConcentration)', () => {
  const position = (over: Partial<CompliancePosition>): CompliancePosition => ({
    segment: 'credito_privado',
    description: 'Papel',
    issuer: null,
    issuerLabel: null,
    indexer: null,
    marketValue: 0,
    assetKey: null,
    instrumentId: null,
    securitized: false,
    missingIssuer: false,
    ...over,
  });

  it('HHI de 4 emissores iguais é 0,25 e dá 4 emissores efetivos', () => {
    expect(hhi([25, 25, 25, 25])).toBeCloseTo(0.25, 10);
    const c = concentration(
      ['A', 'B', 'C', 'D'].map((issuer) => position({ issuer, marketValue: 25 })),
      100,
    );
    expect(c.effectiveIssuers).toBeCloseTo(4, 10);
    expect(c.largestIssuerPct).toBe(25);
    expect(c.top5Pct).toBe(100);
  });

  it('mede tamanho, não direção: o vendido compensa só dentro do emissor (regra 6)', () => {
    const groups = groupExposure(
      [
        position({ issuer: 'A', marketValue: 10 }),
        position({ issuer: 'B', marketValue: -30 }),
        position({ issuer: 'B', marketValue: 5 }),
      ],
      (p) => p.issuer,
      (p) => p.issuer ?? '',
      100,
    );
    expect(groups.map((g) => [g.key, g.value])).toEqual([
      ['B', 25],
      ['A', 10],
    ]);
  });

  it('conta o que ficou sem emissor', () => {
    const c = concentration(
      [
        position({ issuer: null, missingIssuer: true, marketValue: 155 }),
        position({ issuer: 'A', marketValue: 5 }),
      ],
      100,
    );
    expect(c.withoutIssuer).toEqual({ count: 1, value: 155 });
    expect(c.largestIssuerPct).toBe(5);
  });
});

describe('stress por cenário', () => {
  const p = (over: Partial<StressPosition>): StressPosition => ({
    key: 'k',
    label: 'Ativo',
    category: 'acao',
    assetClass: { id: 'acoes', name: 'Ações' },
    marketValue: 0,
    ...over,
  });

  it('cada posição sofre o choque da sua categoria, por categoria e por classe de ativo', () => {
    const r = applyStress(
      [
        p({ key: 'a', category: 'acao', marketValue: 100 }),
        p({
          key: 'b',
          category: 'cota_fii',
          assetClass: { id: 'ativos-reais', name: 'Ativos reais' },
          marketValue: 200,
        }),
        p({
          key: 'c',
          category: 'cri',
          assetClass: { id: 'credito-privado', name: 'Crédito privado' },
          marketValue: 300,
        }),
        p({ key: 'd', category: 'cri', assetClass: null, marketValue: 100 }),
      ],
      { acao: -30, cota_fii: -20, cri: -5 },
      1000,
    );
    expect(r.pnl).toBeCloseTo(-30 - 40 - 15 - 5, 10);
    expect(r.pctNetAssets).toBeCloseTo(-9, 10);
    expect(r.byCategory.map((c) => c.category)).toEqual(['cota_fii', 'acao', 'cri']);
    const credit = r.byAssetClass.find((d) => d.assetClass === 'credito-privado');
    expect(credit).toMatchObject({ name: 'Crédito privado', value: 300 });
    expect(credit?.pnl).toBeCloseTo(-15, 10);
    // A posição sem classe de ativo cai em "Sem classe", e não some do total.
    expect(r.byAssetClass.find((d) => d.assetClass === 'sem_classe')).toMatchObject({
      name: 'Sem classe',
      value: 100,
    });
    expect(r.contributors[0]).toMatchObject({ key: 'b' });
  });

  it('categoria sem choque e linha sem categoria ficam paradas, e o resultado diz quanto', () => {
    const r = applyStress(
      [
        p({ category: 'acao', marketValue: 100 }),
        p({ category: 'imovel', marketValue: 400 }),
        p({ category: null, marketValue: 50 }),
      ],
      { acao: -10 },
      1000,
    );
    expect(r.pnl).toBeCloseTo(-10, 10);
    expect(r.unshocked).toEqual({ value: 450, pctNetAssets: 45 });
  });

  it('vendido ganha com a queda', () => {
    const r = applyStress([p({ category: 'acao', marketValue: -100 })], { acao: -20 }, 100);
    expect(r.pnl).toBeCloseTo(20, 10);
  });
});
