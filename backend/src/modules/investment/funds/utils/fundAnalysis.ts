import { isPlausibleIndexPct, isPlausibleRate } from '@shared/domain/plausibleRate';
import { BLOCK_SEGMENTS, CATEGORY_SEGMENTS, type Segment } from '@shared/domain/segments';

/**
 * Análise › Composição e Vencimentos de uma classe (pacote pagina-fundo, regras 12 a 15, com a
 * decisão de filtrar a taxa implausível). Motor puro e versionado (ADR 0008): recebe as linhas
 * da carteira e devolve os números prontos; a tela só lê.
 */

export const FUND_ANALYSIS_VERSION = '1.0.0';

export interface AnalysisLine {
  /** Bloco do XML (`titprivado`, `cotas`, `acoes`, `opcoesacoes`, `caixa`…). */
  block: string;
  /** A categoria do cadastro, quando a linha tem instrumento: ela manda no segmento. */
  category: string | null;
  description: string;
  code: string | null;
  /** O emissor do cadastro; sem cadastro, o do arquivo. */
  issuerCnpj: string | null;
  issuerLabel: string | null;
  indexer: string | null;
  /** AAAA-MM-DD. */
  maturity: string | null;
  /** Com o sinal da operação: vendida negativa, aluguel zero. */
  marketValue: number;
  notional: number;
  /** `C`, `V`, `T` ou nulo. */
  operation: string | null;
  /** PDD em % (`percprovcred`). */
  provisionPct: number | null;
  riskLevel: string | null;
  /** Os campos do bloco como vieram (`coupom`, `percindex`, `ativobase`…). */
  fields: Record<string, unknown>;
}

export interface AnalysisProvision {
  code: string | null;
  /** `C` (a receber) ou `D` (a pagar). */
  direction: string | null;
  date: string | null;
  value: number;
}

export type FundProfile = 'FIDC' | 'FII' | 'MULTIMERCADO' | 'OUTRO';

/** O perfil pelo tipo ANBIMA do arquivo: 348 FIDC, 374 e 1353 FII, 331 multimercado. */
export function fundProfile(code: string | null): FundProfile {
  if (code === '348') return 'FIDC';
  if (code === '374' || code === '1353') return 'FII';
  if (code === '331') return 'MULTIMERCADO';
  return 'OUTRO';
}

/** O segmento: o da categoria do cadastro; sem cadastro, o do bloco (como no Enquadramento). */
export function segmentOf(line: Pick<AnalysisLine, 'block' | 'category'>): Segment | null {
  return (line.category && CATEGORY_SEGMENTS[line.category]) || BLOCK_SEGMENTS[line.block] || null;
}

const text = (fields: Record<string, unknown>, key: string): string | null => {
  const v = fields[key];
  return typeof v === 'string' && v.trim() ? v.trim() : null;
};
const number = (fields: Record<string, unknown>, key: string): number | null => {
  const v = fields[key];
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export interface Bucket {
  key: string;
  label: string;
  value: number;
  /** % do PL da classe. */
  pctPl: number;
  count: number;
}

const INDEXER_LABELS: Record<string, string> = {
  PRE: 'Prefixado',
  IAP: 'IPCA',
  IPC: 'IPCA',
  IPCA: 'IPCA',
  IGM: 'IGP-M',
  IGP: 'IGP-M',
  IGPM: 'IGP-M',
  DI1: 'CDI',
  DII: 'CDI',
  CDI: 'CDI',
  SEL: 'Selic',
  SLC: 'Selic',
  SELIC: 'Selic',
  TR: 'TR',
  RV: 'Renda variável',
};

export const indexerLabel = (code: string | null) =>
  code ? (INDEXER_LABELS[code.toUpperCase()] ?? code) : 'Sem indexador';

const SEGMENT_LABELS: Record<Segment, string> = {
  credito_privado: 'Crédito privado',
  titulos_publicos: 'Títulos públicos',
  fundos: 'Fundos',
  renda_variavel: 'Renda variável',
  imoveis: 'Imóveis',
  caixa: 'Caixa',
};

function bucketize(
  items: { key: string; label: string; value: number }[],
  pctPl: (v: number) => number,
): Bucket[] {
  const map = new Map<string, Bucket>();
  for (const item of items) {
    const b = map.get(item.key) ?? {
      key: item.key,
      label: item.label,
      value: 0,
      pctPl: 0,
      count: 0,
    };
    b.value += item.value;
    b.count += 1;
    map.set(item.key, b);
  }
  return [...map.values()]
    .map((b) => ({ ...b, pctPl: pctPl(b.value) }))
    .sort((a, b) => b.value - a.value);
}

/* ------------------------------------ composição ------------------------------------ */

export interface Composition {
  profile: FundProfile;
  credit: {
    exposure: number;
    pctPl: number;
    /** Σ valor × % de provisão (regra 12). */
    pddEstimated: number;
    /** PDD ÷ exposição a crédito, em %. */
    pddPctCredit: number;
    provisionedValue: number;
    provisionedPctCredit: number;
    topProvisioned: {
      description: string;
      issuer: string | null;
      marketValue: number;
      provisionPct: number;
      provisionValue: number;
      indexer: string | null;
      maturity: string | null;
    }[];
  };
  issuers: {
    count: number;
    largestPctPl: number;
    top5PctPl: number;
    top: { cnpj: string; label: string; value: number; pctPl: number }[];
  };
  bySegment: Bucket[];
  byIndexer: Bucket[];
  derivatives: {
    hasAny: boolean;
    /** Σ |valor| das posições de mercado, sem caixa e sem aluguel (regra 13). */
    grossExposure: number;
    grossPctPl: number;
    netExposure: number;
    shortValue: number;
    shortPctPl: number;
    shortCount: number;
    options: {
      description: string;
      code: string | null;
      underlying: string | null;
      operation: string | null;
      strike: number | null;
      maturity: string | null;
      marketValue: number;
      hedge: boolean;
    }[];
    lending: {
      description: string;
      code: string | null;
      notional: number;
      rate: number | null;
      maturity: string | null;
    }[];
    lendingNotional: number;
    lendingPctPl: number;
  };
  /** O que falta na carteira para a análise (armadilha 4): a tela diz por quê. */
  gaps: { creditWithoutProvisionData: boolean; creditWithoutIssuer: number };
}

export function computeComposition(
  lines: AnalysisLine[],
  netAssets: number,
  fundTypeCode: string | null,
): Composition {
  const pctPl = (v: number) => (netAssets ? (v / netAssets) * 100 : 0);
  const withSegment = lines.map((l) => ({ ...l, segment: segmentOf(l) }));

  const credit = withSegment.filter((l) => l.segment === 'credito_privado');
  const exposure = credit.reduce((s, l) => s + l.marketValue, 0);
  const provisioned = withSegment.filter((l) => (l.provisionPct ?? 0) > 0);
  const provisionOf = (l: AnalysisLine) => l.marketValue * ((l.provisionPct ?? 0) / 100);
  const pddEstimated = provisioned.reduce((s, l) => s + provisionOf(l), 0);
  const provisionedValue = provisioned.reduce((s, l) => s + l.marketValue, 0);

  const issuerMap = new Map<string, { label: string; value: number }>();
  for (const l of withSegment) {
    if (!l.issuerCnpj) continue;
    const current = issuerMap.get(l.issuerCnpj) ?? {
      label: l.issuerLabel ?? l.issuerCnpj,
      value: 0,
    };
    current.value += l.marketValue;
    issuerMap.set(l.issuerCnpj, current);
  }
  const issuers = [...issuerMap.entries()]
    .map(([cnpj, v]) => ({ cnpj, label: v.label, value: v.value, pctPl: pctPl(v.value) }))
    .sort((a, b) => b.value - a.value);

  // Derivativos, vendidos e aluguel (regra 13): o aluguel (T) não compõe os ativos.
  const market = withSegment.filter((l) => l.segment !== 'caixa' && l.operation !== 'T');
  const shorts = market.filter((l) => l.operation === 'V');
  const options = withSegment
    .filter((l) => l.block === 'opcoesacoes')
    .map((l) => ({
      description: l.description,
      code: l.code,
      underlying: text(l.fields, 'ativobase'),
      operation: l.operation,
      strike: number(l.fields, 'precoexercicio'),
      maturity: l.maturity,
      marketValue: l.marketValue,
      hedge: text(l.fields, 'hedge')?.toUpperCase() === 'S',
    }))
    .sort((a, b) => Math.abs(b.marketValue) - Math.abs(a.marketValue));
  const lending = withSegment
    .filter((l) => l.operation === 'T')
    .map((l) => ({
      description: l.description,
      code: l.code,
      notional: l.notional,
      rate: number(l.fields, 'txalug'),
      maturity: text(l.fields, 'dtvencalug'),
    }))
    .sort((a, b) => b.notional - a.notional);
  const shortValue = shorts.reduce((s, l) => s + l.notional, 0);
  const grossExposure = market.reduce((s, l) => s + Math.abs(l.marketValue), 0);
  const lendingNotional = lending.reduce((s, l) => s + l.notional, 0);

  return {
    profile: fundProfile(fundTypeCode),
    credit: {
      exposure,
      pctPl: pctPl(exposure),
      pddEstimated,
      pddPctCredit: exposure ? (pddEstimated / exposure) * 100 : 0,
      provisionedValue,
      provisionedPctCredit: exposure ? (provisionedValue / exposure) * 100 : 0,
      topProvisioned: provisioned
        .map((l) => ({
          description: l.description,
          issuer: l.issuerLabel ?? l.issuerCnpj,
          marketValue: l.marketValue,
          provisionPct: l.provisionPct ?? 0,
          provisionValue: provisionOf(l),
          indexer: l.indexer,
          maturity: l.maturity,
        }))
        .sort((a, b) => b.provisionValue - a.provisionValue)
        .slice(0, 10),
    },
    issuers: {
      count: issuers.length,
      largestPctPl: issuers[0]?.pctPl ?? 0,
      top5PctPl: pctPl(issuers.slice(0, 5).reduce((s, i) => s + i.value, 0)),
      top: issuers.slice(0, 10),
    },
    bySegment: bucketize(
      withSegment.map((l) => ({
        key: l.segment ?? l.block,
        label: l.segment ? SEGMENT_LABELS[l.segment] : l.block,
        value: l.marketValue,
      })),
      pctPl,
    ),
    byIndexer: bucketize(
      withSegment
        .filter((l) => l.indexer)
        .map((l) => ({
          key: indexerLabel(l.indexer),
          label: indexerLabel(l.indexer),
          value: l.marketValue,
        })),
      pctPl,
    ),
    derivatives: {
      hasAny: shorts.length > 0 || options.length > 0 || lending.length > 0,
      grossExposure,
      grossPctPl: pctPl(grossExposure),
      netExposure: market.reduce((s, l) => s + l.marketValue, 0),
      shortValue,
      shortPctPl: pctPl(shortValue),
      shortCount: shorts.length,
      options,
      lending,
      lendingNotional,
      lendingPctPl: pctPl(lendingNotional),
    },
    gaps: {
      creditWithoutProvisionData: credit.length > 0 && credit.every((l) => l.provisionPct === null),
      creditWithoutIssuer: credit.filter((l) => !l.issuerCnpj).length,
    },
  };
}

/* ------------------------------------ taxa média ------------------------------------ */

export type RateFamily =
  'pre' | 'ipca' | 'igpm' | 'selic' | 'tr' | 'cdi_pct' | 'cdi_spread' | 'outros';

/**
 * A família da taxa pelo indexador (regra 15). O CDI se divide: "% do CDI" quando o % do índice
 * não é 100 e não há cupom; senão "CDI + spread".
 */
export function rateFamily(
  indexer: string | null,
  coupon: number | null,
  pctIndex: number | null,
): RateFamily {
  const c = (indexer ?? '').toUpperCase();
  if (c === 'PRE') return 'pre';
  if (['IAP', 'IPC', 'IPCA'].includes(c)) return 'ipca';
  if (['IGP', 'IGM', 'IGPM'].includes(c)) return 'igpm';
  if (['SLC', 'SEL', 'SELIC'].includes(c)) return 'selic';
  if (c === 'TR') return 'tr';
  if (['DI1', 'DII', 'CDI'].includes(c)) {
    const isPct =
      pctIndex !== null &&
      Math.abs(pctIndex - 100) > 0.5 &&
      (coupon === null || Math.abs(coupon) < 0.01);
    return isPct ? 'cdi_pct' : 'cdi_spread';
  }
  return 'outros';
}

const pt = (v: number) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function rateLabel(family: RateFamily, value: number): string {
  switch (family) {
    case 'pre':
      return `Pré ${pt(value)}%`;
    case 'ipca':
      return `IPCA + ${pt(value)}%`;
    case 'igpm':
      return `IGP-M + ${pt(value)}%`;
    case 'selic':
      return `Selic + ${pt(value)}%`;
    case 'tr':
      return `TR + ${pt(value)}%`;
    case 'cdi_pct':
      return `${pt(value)}% do CDI`;
    case 'cdi_spread':
      return `CDI + ${pt(value)}%`;
    default:
      return `${pt(value)}%`;
  }
}

export interface RateSummary {
  /** A família de maior valor, numa frase ("IPCA + 7,09%"). */
  headline: string | null;
  /** Renda fixa com taxa utilizável. */
  rateValue: number;
  families: {
    family: RateFamily;
    label: string;
    avgRate: number;
    value: number;
    pctOfRated: number;
    count: number;
  }[];
  /** As linhas cuja taxa não é plausível e ficaram fora da média (armadilha 3). */
  excluded: { description: string; rate: number; value: number }[];
}

const RATED_SEGMENTS: (Segment | null)[] = ['credito_privado', 'titulos_publicos'];

/** Taxa média ponderada por família, só com taxa plausível. */
export function computeRateSummary(lines: AnalysisLine[]): RateSummary {
  const agg = new Map<RateFamily, { value: number; weighted: number; count: number }>();
  const excluded: RateSummary['excluded'] = [];
  let rated = 0;
  for (const l of lines) {
    if (!RATED_SEGMENTS.includes(segmentOf(l)) || l.marketValue <= 0) continue;
    const coupon = number(l.fields, 'coupom');
    const pctIndex = number(l.fields, 'percindex');
    const family = rateFamily(l.indexer, coupon, pctIndex);
    const rate = family === 'cdi_pct' ? pctIndex : coupon;
    if (rate === null) continue;
    const plausible = family === 'cdi_pct' ? isPlausibleIndexPct(rate) : isPlausibleRate(rate);
    if (!plausible) {
      excluded.push({ description: l.description, rate, value: l.marketValue });
      continue;
    }
    const a = agg.get(family) ?? { value: 0, weighted: 0, count: 0 };
    a.value += l.marketValue;
    a.weighted += l.marketValue * rate;
    a.count += 1;
    agg.set(family, a);
    rated += l.marketValue;
  }
  const families = [...agg.entries()]
    .map(([family, a]) => {
      const avgRate = a.value ? a.weighted / a.value : 0;
      return {
        family,
        label: rateLabel(family, avgRate),
        avgRate,
        value: a.value,
        pctOfRated: rated ? (a.value / rated) * 100 : 0,
        count: a.count,
      };
    })
    .sort((a, b) => b.value - a.value);
  return { headline: families[0]?.label ?? null, rateValue: rated, families, excluded };
}

/* ------------------------------------ vencimentos ------------------------------------ */

const DAY_MS = 86_400_000;
const daysBetween = (fromIso: string, toIso: string) =>
  Math.round(
    (new Date(`${toIso}T00:00:00Z`).getTime() - new Date(`${fromIso}T00:00:00Z`).getTime()) /
      DAY_MS,
  );

const BUCKETS = [
  { key: 'vencido', label: 'Vencido', min: -Infinity, max: 0 },
  { key: 'ate_6m', label: 'Até 6 meses', min: 0, max: 182 },
  { key: '6_12m', label: '6 a 12 meses', min: 182, max: 365 },
  { key: '1_2a', label: '1 a 2 anos', min: 365, max: 730 },
  { key: '2_5a', label: '2 a 5 anos', min: 730, max: 1825 },
  { key: '5a', label: 'Mais de 5 anos', min: 1825, max: Infinity },
] as const;

export interface Maturities {
  buckets: { key: string; label: string; value: number; count: number; pct: number }[];
  noMaturityValue: number;
  overdueValue: number;
  /** Prazo médio em dias corridos, ponderado pelo valor, só dos não vencidos (regra 14). */
  weightedAvgTermDays: number | null;
  rates: RateSummary;
  upcoming: {
    description: string;
    issuer: string | null;
    maturity: string;
    marketValue: number;
    indexer: string | null;
    days: number;
    riskLevel: string | null;
  }[];
  cashflow: { date: string; direction: string | null; code: string | null; value: number }[];
  receivable: number;
  payable: number;
}

export function computeMaturities(
  lines: AnalysisLine[],
  provisions: AnalysisProvision[],
  asOf: string,
): Maturities {
  const totals = new Map<string, { value: number; count: number }>(
    BUCKETS.map((b) => [b.key, { value: 0, count: 0 }]),
  );
  let noMaturityValue = 0;
  let overdueValue = 0;
  let weighted = 0;
  let base = 0;
  for (const l of lines) {
    if (segmentOf(l) === 'caixa') continue;
    if (!l.maturity) {
      noMaturityValue += l.marketValue;
      continue;
    }
    const days = daysBetween(asOf, l.maturity);
    const bucket =
      BUCKETS.find((b) => days >= b.min && days < b.max) ?? BUCKETS[BUCKETS.length - 1];
    const t = totals.get(bucket.key)!;
    t.value += l.marketValue;
    t.count += 1;
    if (days < 0) overdueValue += l.marketValue;
    else {
      weighted += l.marketValue * days;
      base += l.marketValue;
    }
  }
  const sum = [...totals.values()].reduce((s, t) => s + t.value, 0);
  const cashflow = provisions
    .filter((p): p is AnalysisProvision & { date: string } => p.date !== null)
    .map((p) => ({ date: p.date, direction: p.direction, code: p.code, value: p.value }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const ahead = cashflow.filter((e) => e.date >= asOf);
  return {
    buckets: BUCKETS.map((b) => {
      const t = totals.get(b.key)!;
      return {
        key: b.key,
        label: b.label,
        value: t.value,
        count: t.count,
        pct: sum ? (t.value / sum) * 100 : 0,
      };
    }),
    noMaturityValue,
    overdueValue,
    weightedAvgTermDays: base ? Math.round(weighted / base) : null,
    rates: computeRateSummary(lines),
    upcoming: lines
      .filter((l): l is AnalysisLine & { maturity: string } => l.maturity !== null)
      .map((l) => ({
        description: l.description,
        issuer: l.issuerLabel ?? l.issuerCnpj,
        maturity: l.maturity,
        marketValue: l.marketValue,
        indexer: l.indexer,
        days: daysBetween(asOf, l.maturity),
        riskLevel: l.riskLevel,
      }))
      .filter((m) => m.days >= 0)
      .sort((a, b) => a.days - b.days)
      .slice(0, 20),
    cashflow,
    receivable: ahead.filter((e) => e.direction === 'C').reduce((s, e) => s + e.value, 0),
    payable: ahead.filter((e) => e.direction === 'D').reduce((s, e) => s + e.value, 0),
  };
}
