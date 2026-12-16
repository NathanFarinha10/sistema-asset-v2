import { isPlaceholderIsin } from '@shared/domain/isin';
import { isPlausibleIndexPct, isPlausibleRate } from '@shared/domain/plausibleRate';
import { BLOCK_SEGMENTS, CATEGORY_SEGMENTS, type Segment } from '@shared/domain/segments';

/**
 * Análise › Composição e Vencimentos de uma subclasse (pacote pagina-fundo, regras 12 a 15, com a
 * decisão de filtrar a taxa implausível). Motor puro e versionado (ADR 0008): recebe as linhas
 * da carteira e devolve os números prontos; a tela só lê.
 *
 * 1.1.0: os indicadores que seguem o que a carteira tem (`computeInsights`): o perfil da carteira
 * pelo segmento dominante, concentração por ativo, liquidez, tipo de ativo, fundos investidos,
 * devedores e rating do crédito e imóveis por empreendimento.
 */

export const FUND_ANALYSIS_VERSION = '1.1.0';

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
  /**
   * A ficha do instrumento no cadastro, só dos campos que a análise lê (`devedor`, `devedor_cnpj`,
   * `gestor`, `segmento`, `empreendimento`…). Ausente = o ativo não tem cadastro ou ficha.
   */
  profile?: Record<string, unknown>;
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
  /** % do PL da subclasse. */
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

/* ------------------------------------ indicadores da carteira ------------------------------------ */

/** O rótulo de cada categoria do cadastro, para o "por tipo de ativo". */
const CATEGORY_LABELS: Record<string, string> = {
  cri: 'CRI',
  cra: 'CRA',
  debenture: 'Debêntures',
  ccb: 'CCB',
  cci: 'CCI',
  nota_comercial: 'Notas comerciais',
  titulo_bancario: 'Títulos bancários',
  credito_outro: 'Outros créditos',
  titulo_publico: 'Títulos públicos',
  cota_fidc: 'Cotas de FIDC',
  cota_fii: 'Cotas de FII',
  cota_fundo: 'Cotas de fundos',
  acao: 'Ações',
  participacao: 'Participações',
  opcao: 'Opções',
  derivativo: 'Derivativos',
  imovel: 'Imóveis',
  caixa: 'Caixa',
};

const BLOCK_LABELS: Record<string, string> = {
  titprivado: 'Crédito privado',
  titpublico: 'Títulos públicos',
  cotas: 'Cotas de fundos',
  acoes: 'Ações e cotas listadas',
  opcoesacoes: 'Opções',
  imoveis: 'Imóveis',
  caixa: 'Caixa',
};

const typeLabel = (l: Pick<AnalysisLine, 'block' | 'category'>): string =>
  (l.category && CATEGORY_LABELS[l.category]) || BLOCK_LABELS[l.block] || 'Outros';

/**
 * O que a carteira é, pelo segmento de maior valor (se passa de metade dos ativos); senão, mista.
 * A tela usa a chave para escolher os indicadores que abrem a página.
 */
export type PortfolioCharacter =
  'credito' | 'fundos' | 'imoveis' | 'renda_variavel' | 'liquidez' | 'misto';

const CHARACTER_OF_SEGMENT: Record<Segment, PortfolioCharacter> = {
  credito_privado: 'credito',
  fundos: 'fundos',
  imoveis: 'imoveis',
  renda_variavel: 'renda_variavel',
  titulos_publicos: 'liquidez',
  caixa: 'liquidez',
};

/** A posição que a tela lista: o ativo pelo nome que o analista reconhece. */
const positionName = (l: AnalysisLine): string =>
  isPlaceholderIsin(l.description)
    ? (l.issuerLabel ?? l.issuerCnpj ?? l.code ?? l.description)
    : l.description;

const profileText = (l: AnalysisLine, key: string): string | null => text(l.profile ?? {}, key);

const normalizeName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export interface PositionRow {
  description: string;
  code: string | null;
  type: string;
  value: number;
  pctPl: number;
}

export interface FundHolding extends PositionRow {
  issuer: string | null;
  /** Cotas negociadas em bolsa (bloco de ações do arquivo), as que se vendem no pregão. */
  listed: boolean;
  manager: string | null;
  segment: string | null;
}

export interface Debtor {
  key: string;
  name: string;
  cnpj: string | null;
  value: number;
  pctPl: number;
  assets: number;
}

export interface DevelopmentRow {
  key: string;
  label: string;
  value: number;
  pctPl: number;
  units: number;
  area: number;
  cities: string[];
}

export interface Insights {
  character: { key: PortfolioCharacter; pctPl: number };
  concentration: {
    top1PctPl: number;
    top5PctPl: number;
    top10PctPl: number;
    /** Σ (peso do ativo na carteira sem caixa)²: de 0 a 1; quanto mais alto, mais concentrado. */
    hhi: number;
    /** 1 ÷ HHI: quantos ativos do mesmo tamanho dariam a mesma concentração. */
    effectiveCount: number;
    positions: PositionRow[];
  };
  liquidity: {
    cash: number;
    publicSecurities: number;
    listed: number;
    immediate: number;
    immediatePctPl: number;
    payable: number;
    receivable: number;
    /** Liquidez imediata ÷ a pagar; nulo sem a pagar. */
    coverage: number | null;
  };
  byType: Bucket[];
  funds: null | {
    count: number;
    value: number;
    pctPl: number;
    listedValue: number;
    listedPctFunds: number;
    unlistedValue: number;
    holdings: FundHolding[];
    byManager: Bucket[];
    bySegment: Bucket[];
    withoutManager: number;
  };
  credit: null | {
    debtors: {
      count: number;
      largestPctPl: number;
      top5PctPl: number;
      top: Debtor[];
      withoutDebtor: { count: number; value: number };
    };
    byRating: Bucket[];
  };
  realEstate: null | {
    units: number;
    value: number;
    pctPl: number;
    totalArea: number;
    byDevelopment: DevelopmentRow[];
    byUnitType: Bucket[];
  };
}

/**
 * Os indicadores que seguem o que a carteira tem (pedido do usuário de 10/12/2026): um fundo de
 * cotas de FII não é lido como um FIDC. O que depende do cadastro do ativo (devedor, gestor,
 * segmento, empreendimento) só sai quando o cadastro tem o dado, e a contagem do que falta vai
 * junto, para a tela dizer onde completar.
 */
export function computeInsights(
  lines: AnalysisLine[],
  provisions: AnalysisProvision[],
  netAssets: number,
): Insights {
  const pctPl = (v: number) => (netAssets ? (v / netAssets) * 100 : 0);
  const rows = lines.map((l) => ({ line: l, segment: segmentOf(l) }));
  // O que é posição comprada: sem o vendido e sem o aluguel (que não compõe os ativos).
  const held = rows.filter((r) => r.line.marketValue > 0 && r.line.operation !== 'T');
  const heldTotal = held.reduce((s, r) => s + r.line.marketValue, 0);

  // O perfil da carteira.
  const bySegmentValue = new Map<Segment, number>();
  for (const r of held) {
    if (r.segment)
      bySegmentValue.set(r.segment, (bySegmentValue.get(r.segment) ?? 0) + r.line.marketValue);
  }
  const dominant = [...bySegmentValue.entries()].sort((a, b) => b[1] - a[1])[0];
  const character: Insights['character'] =
    dominant && heldTotal > 0 && dominant[1] / heldTotal > 0.5
      ? { key: CHARACTER_OF_SEGMENT[dominant[0]], pctPl: pctPl(dominant[1]) }
      : { key: 'misto', pctPl: 0 };

  // Concentração por ativo, sem o caixa.
  const assets = new Map<string, PositionRow>();
  for (const r of held) {
    if (r.segment === 'caixa') continue;
    const description = positionName(r.line);
    const key = r.line.code ?? description;
    const current = assets.get(key) ?? {
      description,
      code: r.line.code,
      type: typeLabel(r.line),
      value: 0,
      pctPl: 0,
    };
    current.value += r.line.marketValue;
    assets.set(key, current);
  }
  const positions = [...assets.values()]
    .map((a) => ({ ...a, pctPl: pctPl(a.value) }))
    .sort((a, b) => b.value - a.value);
  const assetsTotal = positions.reduce((s, p) => s + p.value, 0);
  const hhi = assetsTotal ? positions.reduce((s, p) => s + (p.value / assetsTotal) ** 2, 0) : 0;
  const sumTop = (n: number) => pctPl(positions.slice(0, n).reduce((s, p) => s + p.value, 0));

  // Liquidez imediata: caixa, títulos públicos e o que se vende em bolsa.
  const sumWhere = (fn: (r: (typeof held)[number]) => boolean) =>
    held.filter(fn).reduce((s, r) => s + r.line.marketValue, 0);
  const cash = sumWhere((r) => r.segment === 'caixa');
  const publicSecurities = sumWhere((r) => r.segment === 'titulos_publicos');
  const listed = sumWhere((r) => r.line.block === 'acoes');
  const immediate = cash + publicSecurities + listed;
  const payable = provisions.filter((p) => p.direction === 'D').reduce((s, p) => s + p.value, 0);
  const receivable = provisions.filter((p) => p.direction === 'C').reduce((s, p) => s + p.value, 0);

  const byType = bucketize(
    held.map((r) => ({
      key: typeLabel(r.line),
      label: typeLabel(r.line),
      value: r.line.marketValue,
    })),
    pctPl,
  );

  // Fundos investidos.
  const fundRows = held.filter((r) => r.segment === 'fundos');
  const funds: Insights['funds'] = fundRows.length
    ? (() => {
        const value = fundRows.reduce((s, r) => s + r.line.marketValue, 0);
        const holdings = fundRows
          .map((r): FundHolding => {
            const description = positionName(r.line);
            return {
              description,
              code: r.line.code,
              type: typeLabel(r.line),
              value: r.line.marketValue,
              pctPl: pctPl(r.line.marketValue),
              issuer: r.line.issuerLabel ?? r.line.issuerCnpj,
              listed: r.line.block === 'acoes',
              manager: profileText(r.line, 'gestor'),
              segment: profileText(r.line, 'segmento'),
            };
          })
          .sort((a, b) => b.value - a.value);
        const listedValue = holdings.filter((h) => h.listed).reduce((s, h) => s + h.value, 0);
        const bucketOf = (pick: (h: FundHolding) => string | null) =>
          bucketize(
            holdings.flatMap((h) => {
              const label = pick(h);
              return label ? [{ key: label, label, value: h.value }] : [];
            }),
            pctPl,
          );
        return {
          count: holdings.length,
          value,
          pctPl: pctPl(value),
          listedValue,
          listedPctFunds: value ? (listedValue / value) * 100 : 0,
          unlistedValue: value - listedValue,
          holdings,
          byManager: bucketOf((h) => h.manager),
          bySegment: bucketOf((h) => h.segment),
          withoutManager: holdings.filter((h) => !h.manager).length,
        };
      })()
    : null;

  // Crédito: devedores (do cadastro de cada ativo) e rating.
  const creditRows = held.filter((r) => r.segment === 'credito_privado');
  const credit: Insights['credit'] = creditRows.length
    ? (() => {
        const debtorMap = new Map<string, Debtor>();
        let withoutCount = 0;
        let withoutValue = 0;
        for (const r of creditRows) {
          const name = profileText(r.line, 'devedor');
          const cnpj = (profileText(r.line, 'devedor_cnpj') ?? '').replace(/\D/g, '') || null;
          if (!name && !cnpj) {
            withoutCount += 1;
            withoutValue += r.line.marketValue;
            continue;
          }
          const key = cnpj ?? normalizeName(name ?? '');
          const current = debtorMap.get(key) ?? {
            key,
            name: name ?? (cnpj as string),
            cnpj,
            value: 0,
            pctPl: 0,
            assets: 0,
          };
          current.value += r.line.marketValue;
          current.assets += 1;
          debtorMap.set(key, current);
        }
        const debtors = [...debtorMap.values()]
          .map((d) => ({ ...d, pctPl: pctPl(d.value) }))
          .sort((a, b) => b.value - a.value);
        return {
          debtors: {
            count: debtors.length,
            largestPctPl: debtors[0]?.pctPl ?? 0,
            top5PctPl: pctPl(debtors.slice(0, 5).reduce((s, d) => s + d.value, 0)),
            top: debtors.slice(0, 10),
            withoutDebtor: { count: withoutCount, value: withoutValue },
          },
          byRating: bucketize(
            creditRows.map((r) => {
              const rating = profileText(r.line, 'rating_nota')?.toUpperCase() ?? 'Sem rating';
              return { key: rating, label: rating, value: r.line.marketValue };
            }),
            pctPl,
          ),
        };
      })()
    : null;

  // Imóveis, por empreendimento.
  const propertyRows = held.filter((r) => r.segment === 'imoveis');
  const realEstate: Insights['realEstate'] = propertyRows.length
    ? (() => {
        const map = new Map<string, DevelopmentRow & { citySet: Set<string> }>();
        let totalArea = 0;
        for (const r of propertyRows) {
          const label = profileText(r.line, 'empreendimento') ?? 'Sem empreendimento no cadastro';
          const area = number(r.line.profile ?? {}, 'area_total') ?? 0;
          const city = profileText(r.line, 'cidade');
          const current = map.get(label) ?? {
            key: label,
            label,
            value: 0,
            pctPl: 0,
            units: 0,
            area: 0,
            cities: [],
            citySet: new Set<string>(),
          };
          current.value += r.line.marketValue;
          current.units += 1;
          current.area += area;
          totalArea += area;
          if (city) current.citySet.add(city);
          map.set(label, current);
        }
        const value = propertyRows.reduce((s, r) => s + r.line.marketValue, 0);
        return {
          units: propertyRows.length,
          value,
          pctPl: pctPl(value),
          totalArea,
          byDevelopment: [...map.values()]
            .map(({ citySet, ...d }) => ({
              ...d,
              pctPl: pctPl(d.value),
              cities: [...citySet].sort(),
            }))
            .sort((a, b) => b.value - a.value),
          byUnitType: bucketize(
            propertyRows.map((r) => {
              const label = profileText(r.line, 'tipo_unidade') ?? 'Sem tipo no cadastro';
              return { key: label, label, value: r.line.marketValue };
            }),
            pctPl,
          ),
        };
      })()
    : null;

  return {
    character,
    concentration: {
      top1PctPl: sumTop(1),
      top5PctPl: sumTop(5),
      top10PctPl: sumTop(10),
      hhi,
      effectiveCount: hhi > 0 ? 1 / hhi : 0,
      positions: positions.slice(0, 10),
    },
    liquidity: {
      cash,
      publicSecurities,
      listed,
      immediate,
      immediatePctPl: pctPl(immediate),
      payable,
      receivable,
      coverage: payable > 0 ? immediate / payable : null,
    },
    byType,
    funds,
    credit,
    realEstate,
  };
}
