import type { CompliancePosition } from '@shared/domain/portfolioPositions';

import {
  MAX_GAP_BUSINESS_DAYS,
  MIN_OBSERVATIONS,
  NO_ASSET_CLASS,
  NO_ASSET_CLASS_LABEL,
  WINDOW_BUSINESS_DAYS,
  Z_95,
  Z_99,
  type StressCategory,
} from './policy';

/**
 * O motor de risco (pacote controle, `computeRiskReport` de `carteiras-helpers`). Puro. Vem do
 * sistema anterior: as estatísticas da cota (`computeMarket`) e a concentração
 * (`computeConcentration`). É construção nova, sem equivalente lá: a janela, a exposição por
 * classe de ativo e o stress por cenário.
 */

/* ------------------------------------ mercado ------------------------------------ */

export interface SeriesPoint {
  date: string;
  quotaValue: number;
}

export interface WindowReturns {
  from: string | null;
  to: string | null;
  returns: { date: string; value: number }[];
  /** Retornos que atravessavam uma lacuna de mais de 5 dias úteis: ficaram de fora. */
  skippedGaps: number;
  /** Os pontos da janela, para o drawdown. */
  points: SeriesPoint[];
}

/**
 * Os retornos diários da cota (já ajustada por eventos) nos últimos 252 dias úteis até `asOf`.
 * O retorno entre duas cotas mais distantes que 5 dias úteis não é diário (o buraco da série
 * esconderia meses numa observação só) e fica de fora, contado.
 */
export function windowReturns(
  series: SeriesPoint[],
  asOf: string,
  businessDaysBetween: (from: string, to: string) => number,
  window = WINDOW_BUSINESS_DAYS,
): WindowReturns {
  const points = [...series]
    .filter((p) => p.date <= asOf && p.quotaValue > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .filter((p) => businessDaysBetween(p.date, asOf) <= window);
  const returns: { date: string; value: number }[] = [];
  let skippedGaps = 0;
  for (let i = 1; i < points.length; i += 1) {
    const previous = points[i - 1];
    const current = points[i];
    if (businessDaysBetween(previous.date, current.date) > MAX_GAP_BUSINESS_DAYS) {
      skippedGaps += 1;
      continue;
    }
    returns.push({ date: current.date, value: current.quotaValue / previous.quotaValue - 1 });
  }
  return {
    from: points[0]?.date ?? null,
    to: points[points.length - 1]?.date ?? null,
    returns,
    skippedGaps,
    points,
  };
}

/** Quantil com interpolação linear sobre a lista ordenada (o mesmo do sistema anterior). */
export function quantile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const index = p * (sortedAsc.length - 1);
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  if (lo === hi) return sortedAsc[lo];
  return sortedAsc[lo] + (sortedAsc[hi] - sortedAsc[lo]) * (index - lo);
}

export interface MarketRisk {
  applicable: boolean;
  observations: number;
  dailyVol: number;
  annualVol: number;
  varHist95: number;
  varHist99: number;
  varParam95: number;
  varParam99: number;
  cvar95: number;
  varHist95Brl: number;
  worstDay: { date: string; value: number } | null;
  /** O maior recuo da cota dentro da janela. */
  maxDrawdown: number;
}

/**
 * As estatísticas dos retornos diários (`computeMarket`, portada): volatilidade amostral × √252,
 * VaR histórico (quantil com interpolação, piso zero) e paramétrico (z × σ, sem média), CVaR 95%
 * (a média dos retornos até o quantil de 5%), VaR em R$ sobre o PL e o pior dia. Com menos de 60
 * observações não se calcula.
 */
export function marketRisk(
  window: Pick<WindowReturns, 'returns' | 'points'>,
  netAssets: number,
  minObservations = MIN_OBSERVATIONS,
): MarketRisk {
  const values = window.returns.map((r) => r.value);
  const n = values.length;
  const empty: MarketRisk = {
    applicable: false,
    observations: n,
    dailyVol: 0,
    annualVol: 0,
    varHist95: 0,
    varHist99: 0,
    varParam95: 0,
    varParam99: 0,
    cvar95: 0,
    varHist95Brl: 0,
    worstDay: null,
    maxDrawdown: 0,
  };
  if (n < minObservations) return empty;
  const mean = values.reduce((s, r) => s + r, 0) / n;
  const variance = values.reduce((s, r) => s + (r - mean) ** 2, 0) / (n - 1);
  const dailyVol = Math.sqrt(variance);
  const sorted = [...values].sort((a, b) => a - b);
  const q05 = quantile(sorted, 0.05);
  const q01 = quantile(sorted, 0.01);
  const tail = sorted.filter((r) => r <= q05);
  const varHist95 = Math.max(0, -q05);
  const worst = window.returns.reduce((w, r) => (r.value < w.value ? r : w), window.returns[0]);
  let peak = 0;
  let maxDrawdown = 0;
  for (const p of window.points) {
    peak = Math.max(peak, p.quotaValue);
    if (peak > 0) maxDrawdown = Math.min(maxDrawdown, p.quotaValue / peak - 1);
  }
  return {
    applicable: true,
    observations: n,
    dailyVol,
    annualVol: dailyVol * Math.sqrt(252),
    varHist95,
    varHist99: Math.max(0, -q01),
    varParam95: Z_95 * dailyVol,
    varParam99: Z_99 * dailyVol,
    cvar95: tail.length ? Math.max(0, -(tail.reduce((s, r) => s + r, 0) / tail.length)) : varHist95,
    varHist95Brl: varHist95 * Math.max(0, netAssets),
    worstDay: worst.value < 0 ? worst : null,
    maxDrawdown,
  };
}

/* ------------------------------------ concentração ------------------------------------ */

export interface Group {
  key: string;
  label: string;
  value: number;
  pct: number;
}

/** HHI sobre o tamanho das exposições: Σ (wᵢ)², de perto de 0 (pulverizado) a 1 (um só). */
export function hhi(values: number[]): number {
  const total = values.reduce((s, v) => s + v, 0);
  if (total <= 0) return 0;
  return values.reduce((s, v) => s + (v / total) ** 2, 0);
}

/**
 * Agrupa e toma cada grupo em módulo (regra 6: concentração mede tamanho, não direção; o
 * vendido é compensado dentro do grupo, não contra outro grupo).
 */
export function groupExposure<T extends { marketValue: number }>(
  items: T[],
  key: (item: T) => string | null,
  label: (item: T) => string,
  netAssets: number,
): Group[] {
  const groups = new Map<string, { label: string; value: number }>();
  for (const item of items) {
    const k = key(item);
    if (k === null) continue;
    const g = groups.get(k);
    if (g) g.value += item.marketValue;
    else groups.set(k, { label: label(item), value: item.marketValue });
  }
  return [...groups.entries()]
    .map(([k, g]) => ({
      key: k,
      label: g.label,
      value: Math.abs(g.value),
      pct: netAssets > 0 ? (Math.abs(g.value) / netAssets) * 100 : 0,
    }))
    .sort((a, b) => b.value - a.value);
}

export interface Concentration {
  hhiIssuer: number;
  effectiveIssuers: number;
  largestIssuerPct: number;
  top5Pct: number;
  top10Pct: number;
  hhiSegment: number;
  hhiIndexer: number;
  topIssuers: Group[];
  /** Valor das posições que deviam ter emissor e não têm (ficam fora da concentração). */
  withoutIssuer: { count: number; value: number };
}

/** A concentração (`computeConcentration`, portada), sobre as posições do Enquadramento. */
export function concentration(positions: CompliancePosition[], netAssets: number): Concentration {
  const issuers = groupExposure(
    positions,
    (p) => p.issuer?.trim() || null,
    (p) => p.issuerLabel ?? p.issuer ?? '',
    netAssets,
  );
  const sumPct = (list: Group[]) => list.reduce((s, g) => s + g.pct, 0);
  const segments = groupExposure(
    positions,
    (p) => p.segment,
    (p) => p.segment,
    netAssets,
  );
  const indexers = groupExposure(
    positions,
    (p) => p.indexer?.trim() || null,
    (p) => p.indexer ?? '',
    netAssets,
  );
  const issuerHhi = hhi(issuers.map((g) => g.value));
  const missing = positions.filter((p) => p.missingIssuer);
  return {
    hhiIssuer: issuerHhi,
    effectiveIssuers: issuerHhi > 0 ? 1 / issuerHhi : 0,
    largestIssuerPct: issuers[0]?.pct ?? 0,
    top5Pct: sumPct(issuers.slice(0, 5)),
    top10Pct: sumPct(issuers.slice(0, 10)),
    hhiSegment: hhi(segments.map((g) => g.value)),
    hhiIndexer: hhi(indexers.map((g) => g.value)),
    topIssuers: issuers.slice(0, 10),
    withoutIssuer: {
      count: missing.length,
      value: missing.reduce((s, p) => s + Math.abs(p.marketValue), 0),
    },
  };
}

/* ------------------------------------ stress ------------------------------------ */

export interface StressPosition {
  key: string;
  label: string;
  category: StressCategory | null;
  /** A classe de ativo de topo do ativo (id e nome); nula quando o ativo não tem classe. */
  assetClass: { id: string; name: string | null } | null;
  marketValue: number;
}

export interface StressResult {
  /** Resultado em R$: negativo é perda. */
  pnl: number;
  pctNetAssets: number;
  byCategory: { category: StressCategory; shockPct: number; value: number; pnl: number }[];
  /** Por classe de ativo (`sem_classe` junta as posições sem classe). */
  byAssetClass: { assetClass: string; name: string; value: number; pnl: number }[];
  /** As posições que mais perdem. */
  contributors: {
    key: string;
    label: string;
    category: StressCategory | null;
    value: number;
    pnl: number;
  }[];
  /** O que o cenário não choca (categoria sem choque ou linha sem categoria). */
  unshocked: { value: number; pctNetAssets: number };
}

/**
 * Aplica o cenário: cada posição perde (ou ganha) o choque da sua categoria, em % do valor. A
 * categoria sem choque no cenário fica parada, e o resultado diz quanto ficou de fora: um
 * cenário que não fala de cota de FII não diz nada sobre um fundo de cotas de FII.
 */
export function applyStress(
  positions: StressPosition[],
  shocks: Partial<Record<StressCategory, number>>,
  netAssets: number,
): StressResult {
  const pctOf = (v: number) => (netAssets > 0 ? (v / netAssets) * 100 : 0);
  const byCategory = new Map<StressCategory, { shockPct: number; value: number; pnl: number }>();
  const byAssetClass = new Map<string, { name: string; value: number; pnl: number }>();
  const contributors: StressResult['contributors'] = [];
  let pnl = 0;
  let unshocked = 0;
  for (const p of positions) {
    const shock = p.category === null ? undefined : shocks[p.category];
    if (shock === undefined || p.category === null) {
      unshocked += Math.abs(p.marketValue);
      continue;
    }
    const result = (p.marketValue * shock) / 100;
    pnl += result;
    const c = byCategory.get(p.category) ?? { shockPct: shock, value: 0, pnl: 0 };
    c.value += p.marketValue;
    c.pnl += result;
    byCategory.set(p.category, c);
    const classId = p.assetClass?.id ?? NO_ASSET_CLASS;
    const d = byAssetClass.get(classId) ?? {
      name: p.assetClass?.name ?? NO_ASSET_CLASS_LABEL,
      value: 0,
      pnl: 0,
    };
    d.value += p.marketValue;
    d.pnl += result;
    byAssetClass.set(classId, d);
    if (result !== 0) {
      contributors.push({
        key: p.key,
        label: p.label,
        category: p.category,
        value: p.marketValue,
        pnl: result,
      });
    }
  }
  return {
    pnl,
    pctNetAssets: pctOf(pnl),
    byCategory: [...byCategory.entries()]
      .map(([category, c]) => ({ category, ...c }))
      .sort((a, b) => a.pnl - b.pnl),
    byAssetClass: [...byAssetClass.entries()]
      .map(([assetClass, d]) => ({ assetClass, ...d }))
      .sort((a, b) => a.pnl - b.pnl),
    contributors: contributors.sort((a, b) => a.pnl - b.pnl).slice(0, 10),
    unshocked: { value: unshocked, pctNetAssets: pctOf(unshocked) },
  };
}
