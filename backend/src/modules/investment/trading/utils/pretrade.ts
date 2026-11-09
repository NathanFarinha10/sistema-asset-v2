import type { Segment } from '../types/trading.types';

/**
 * Motor do pré-trade (portado de `pretrade-helpers`, `carteiras-helpers` e
 * `compliance-helpers` do sistema anterior; pacote esteira-e-comite). Puro: recebe a carteira
 * da data-base, as regras e a operação, e devolve o impacto que se congela na etapa e na ata.
 *
 * Fica para o pacote de risco (as funções de concentração interna, liquidez e resgate não
 * vieram neste pacote, e função sem código não se porta): liquidez D+30, ativos ilíquidos,
 * limites internos da configuração de risco e cobertura do resgate.
 */
export const PRETRADE_ENGINE_VERSION = '1.0.0';

/** Teto de taxa que ainda faz sentido num papel de carteira (% a.a.). */
export const MAX_PLAUSIBLE_RATE = 60;
/** Tolerância das regras de enquadramento, em pontos percentuais do PL. */
export const RULE_TOLERANCE_PP = 0.1;

export interface PretradePosition {
  segment: Segment;
  description: string;
  issuer: string | null;
  indexer: string | null;
  marketValue: number;
  /** Taxa (% a.a.) declarada; o `coupom` do XML nem sempre é taxa (ver `isPlausibleRate`). */
  rate: number | null;
  /** Vencimento AAAA-MM-DD. */
  maturity: string | null;
}

export interface PretradeTrade {
  side: 'compra' | 'venda';
  segment: Segment;
  description: string;
  issuer: string | null;
  indexer: string | null;
  /** Financeiro digitado; quantidade × preço manda quando os dois vêm. */
  amount: number;
  quantity?: number | null;
  unitPrice?: number | null;
  rate?: number | null;
  maturity?: string | null;
}

export interface PretradeFlow {
  kind: 'captacao' | 'resgate';
  amount: number;
}

export type RuleKind = 'segment_min' | 'segment_max' | 'issuer_max' | 'indexador_max' | 'asset_max';
export type RuleSource = 'cvm175' | 'anbima' | 'regulamento' | 'interno';
export const RULE_SOURCE_LABELS: Record<RuleSource, string> = {
  cvm175: 'CVM 175',
  anbima: 'ANBIMA',
  regulamento: 'Regulamento',
  interno: 'Interno',
};

export interface ComplianceRule {
  id: string;
  name: string;
  kind: RuleKind;
  target: string | null;
  limitPct: number;
  direction: 'max' | 'min';
  severity: 'bloqueante' | 'alerta';
  source: RuleSource;
  active: boolean;
}

export interface RuleCheck extends ComplianceRule {
  actual: number;
  ok: boolean;
}

export interface PretradeMetrics {
  netWorth: number;
  cashPct: number;
  largestIssuerPct: number;
  top5Pct: number;
  /** Taxa média ponderada (% a.a.) dos ativos com taxa plausível. */
  carryPct: number;
  /** Quanto da exposição bruta entrou nessa média (sem isso o carrego mente). */
  carryCoveragePct: number;
  /** Prazo médio ponderado até o vencimento, em anos. */
  durationYears: number;
  durationCoveragePct: number;
  bySegment: { segment: Segment; value: number; pct: number }[];
  byIndexer: { indexer: string; value: number; pct: number }[];
}

export interface PretradeAlert {
  id: string;
  level: 'bloqueante' | 'alerta' | 'info';
  message: string;
}

export interface PretradeSimulation {
  before: PretradeMetrics;
  after: PretradeMetrics;
  /** Negativo = a operação consome caixa. */
  netCashImpact: number;
  netWorthBefore: number;
  netWorthAfter: number;
  complianceBefore: RuleCheck[];
  complianceAfter: RuleCheck[];
  newBreaches: RuleCheck[];
  curedBreaches: RuleCheck[];
  alerts: PretradeAlert[];
}

/** A taxa informada dá para usar numa média, ou é outra coisa disfarçada de taxa? */
export function isPlausibleRate(rate: number | null | undefined): boolean {
  return rate != null && Number.isFinite(rate) && rate >= 0 && rate <= MAX_PLAUSIBLE_RATE;
}

/** Financeiro da operação: quantidade × preço quando os dois vieram, senão o valor digitado. */
export function tradeValue(trade: PretradeTrade): number {
  const { quantity, unitPrice } = trade;
  if (
    quantity != null &&
    unitPrice != null &&
    Number.isFinite(quantity) &&
    Number.isFinite(unitPrice)
  ) {
    return quantity * unitPrice;
  }
  return trade.amount || 0;
}

/**
 * Carteira projetada depois das operações e dos fluxos de passivo. Comprar troca caixa por
 * ativo (PL constante); captar e resgatar mudam o PL. O caixa soma na linha que já existe:
 * duas linhas de caixa que se anulam inflariam a exposição bruta.
 */
export function projectPortfolio(
  positions: PretradePosition[],
  netWorth: number,
  trades: PretradeTrade[],
  flows: PretradeFlow[] = [],
): { positions: PretradePosition[]; cashDelta: number; netWorth: number } {
  const projected = positions.map((p) => ({ ...p }));
  let cashDelta = 0;
  for (const trade of trades) {
    const value = tradeValue(trade);
    const sign = trade.side === 'compra' ? 1 : -1;
    projected.push({
      segment: trade.segment,
      description: trade.description,
      issuer: trade.issuer,
      indexer: trade.indexer,
      marketValue: sign * value,
      rate: trade.rate ?? null,
      maturity: trade.maturity ?? null,
    });
    cashDelta -= sign * value;
  }
  let netWorthDelta = 0;
  for (const flow of flows) {
    const sign = flow.kind === 'captacao' ? 1 : -1;
    netWorthDelta += sign * Math.abs(flow.amount || 0);
    cashDelta += sign * Math.abs(flow.amount || 0);
  }
  const cashIndex = projected.findIndex((p) => p.segment === 'caixa');
  if (cashIndex >= 0) {
    const cash = projected[cashIndex];
    projected[cashIndex] = { ...cash, marketValue: cash.marketValue + cashDelta };
  } else {
    projected.push({
      segment: 'caixa',
      description: 'Caixa',
      issuer: null,
      indexer: null,
      marketValue: cashDelta,
      rate: null,
      maturity: null,
    });
  }
  return { positions: projected, cashDelta, netWorth: netWorth + netWorthDelta };
}

const pct = (value: number, base: number): number => (base ? (value / base) * 100 : 0);

/** Número para a mensagem que a pessoa lê, no formato brasileiro. */
const br = (value: number, digits: number): string =>
  value.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const sumBy = (positions: PretradePosition[], key: (p: PretradePosition) => string | null) => {
  const totals = new Map<string, number>();
  for (const p of positions) {
    const k = key(p);
    if (k) totals.set(k, (totals.get(k) ?? 0) + p.marketValue);
  }
  return totals;
};

const yearsBetween = (from: string, to: string): number =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / (365.25 * 86_400_000);

export function portfolioMetrics(
  positions: PretradePosition[],
  netWorth: number,
  today: string,
): PretradeMetrics {
  const bySegmentMap = sumBy(positions, (p) => p.segment);
  const issuers = [...sumBy(positions, (p) => p.issuer?.trim() || null).values()].sort(
    (a, b) => b - a,
  );
  const byIndexerMap = sumBy(positions, (p) => p.indexer?.trim() || null);
  const gross = positions.reduce((s, p) => s + Math.abs(p.marketValue), 0);

  let carryWeight = 0;
  let carrySum = 0;
  let durationWeight = 0;
  let durationSum = 0;
  for (const p of positions) {
    if (p.marketValue <= 0) continue;
    if (isPlausibleRate(p.rate)) {
      carryWeight += p.marketValue;
      carrySum += p.marketValue * (p.rate ?? 0);
    }
    if (p.maturity && p.maturity > today) {
      durationWeight += p.marketValue;
      durationSum += p.marketValue * yearsBetween(today, p.maturity);
    }
  }

  return {
    netWorth,
    cashPct: pct(bySegmentMap.get('caixa') ?? 0, netWorth),
    largestIssuerPct: pct(issuers[0] ?? 0, netWorth),
    top5Pct: pct(
      issuers.slice(0, 5).reduce((s, v) => s + v, 0),
      netWorth,
    ),
    carryPct: carryWeight ? carrySum / carryWeight : 0,
    carryCoveragePct: Math.min(100, pct(carryWeight, gross)),
    durationYears: durationWeight ? durationSum / durationWeight : 0,
    durationCoveragePct: Math.min(100, pct(durationWeight, gross)),
    bySegment: [...bySegmentMap.entries()].map(([segment, value]) => ({
      segment: segment as Segment,
      value,
      pct: pct(value, netWorth),
    })),
    byIndexer: [...byIndexerMap.entries()]
      .map(([indexer, value]) => ({ indexer, value, pct: pct(value, netWorth) }))
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value)),
  };
}

/* ------------------------------------ enquadramento ------------------------------------ */

const template = (
  name: string,
  kind: RuleKind,
  target: string | null,
  limitPct: number,
  direction: 'max' | 'min',
  severity: 'bloqueante' | 'alerta',
  source: RuleSource,
): ComplianceRule => ({
  id: `tpl:${kind}:${target ?? 'all'}`,
  name,
  kind,
  target,
  limitPct,
  direction,
  severity,
  source,
  active: true,
});

/**
 * Regras-modelo (CVM/ANBIMA) por perfil. São ponto de partida, não o regulamento de nenhum
 * fundo: as regras do regulamento entram no pacote de enquadramento.
 */
export function ruleTemplates(profile: 'FIDC' | 'outro'): ComplianceRule[] {
  const base = [
    template('Concentração máxima por emissor', 'issuer_max', null, 20, 'max', 'alerta', 'anbima'),
    template('Concentração máxima por ativo', 'asset_max', null, 20, 'max', 'alerta', 'interno'),
  ];
  if (profile === 'FIDC') {
    base.unshift(
      template(
        'Mínimo em direitos creditórios',
        'segment_min',
        'credito_privado',
        50,
        'min',
        'bloqueante',
        'cvm175',
      ),
    );
  }
  return base;
}

function actualFor(rule: ComplianceRule, positions: PretradePosition[], netWorth: number): number {
  switch (rule.kind) {
    case 'segment_min':
    case 'segment_max':
      return pct(
        positions.filter((p) => p.segment === rule.target).reduce((s, p) => s + p.marketValue, 0),
        netWorth,
      );
    case 'issuer_max':
    case 'indexador_max': {
      const key = rule.kind === 'issuer_max' ? 'issuer' : 'indexer';
      if (rule.target) {
        return pct(
          positions.filter((p) => p[key] === rule.target).reduce((s, p) => s + p.marketValue, 0),
          netWorth,
        );
      }
      const totals = [...sumBy(positions, (p) => p[key]).values()];
      return pct(totals.length ? Math.max(...totals) : 0, netWorth);
    }
    case 'asset_max':
      return pct(positions.length ? Math.max(...positions.map((p) => p.marketValue)) : 0, netWorth);
  }
}

/** Avalia as regras ativas contra a carteira, com tolerância de 0,1 pp. */
export function evaluateRules(
  rules: ComplianceRule[],
  positions: PretradePosition[],
  netWorth: number,
): RuleCheck[] {
  return rules
    .filter((r) => r.active)
    .map((r) => {
      const actual = actualFor(r, positions, netWorth);
      const ok =
        r.direction === 'max'
          ? actual <= r.limitPct + RULE_TOLERANCE_PP
          : actual >= r.limitPct - RULE_TOLERANCE_PP;
      return { ...r, actual, ok };
    });
}

const ruleKey = (c: RuleCheck) => `${c.id}|${c.kind}|${c.target ?? ''}`;

/* ------------------------------------ simulação ------------------------------------ */

export function simulatePretrade(input: {
  positions: PretradePosition[];
  netWorth: number;
  rules: ComplianceRule[];
  trades: PretradeTrade[];
  flows?: PretradeFlow[];
  today: string;
}): PretradeSimulation {
  const { positions, netWorth, rules, trades, flows = [], today } = input;
  const projection = projectPortfolio(positions, netWorth, trades, flows);
  const before = portfolioMetrics(positions, netWorth, today);
  const after = portfolioMetrics(projection.positions, projection.netWorth, today);
  const complianceBefore = evaluateRules(rules, positions, netWorth);
  const complianceAfter = evaluateRules(rules, projection.positions, projection.netWorth);
  const beforeByRule = new Map(complianceBefore.map((c) => [ruleKey(c), c]));
  const newBreaches = complianceAfter.filter(
    (c) => !c.ok && beforeByRule.get(ruleKey(c))?.ok !== false,
  );
  const curedBreaches = complianceAfter.filter(
    (c) => c.ok && beforeByRule.get(ruleKey(c))?.ok === false,
  );

  const alerts: PretradeAlert[] = [];
  for (const c of newBreaches) {
    alerts.push({
      id: `breach:${c.id}`,
      level: c.severity === 'bloqueante' ? 'bloqueante' : 'alerta',
      message: `${c.name} passa a ${br(c.actual, 1)}% (limite ${c.direction === 'max' ? 'máx.' : 'mín.'} ${br(c.limitPct, 0)}%).`,
    });
  }
  for (const c of curedBreaches) {
    alerts.push({
      id: `cured:${c.id}`,
      level: 'info',
      message: `${c.name} volta ao enquadramento com esta operação.`,
    });
  }
  if (after.cashPct < 0) {
    alerts.push({
      id: 'caixa_negativo',
      level: 'bloqueante',
      message: `A operação deixa o caixa em ${br(after.cashPct, 1)}% do PL: não há dinheiro para liquidá-la.`,
    });
  }
  const withoutRate = trades.filter((t) => t.side === 'compra' && !isPlausibleRate(t.rate));
  if (withoutRate.length) {
    alerts.push({
      id: 'sem_taxa',
      level: 'info',
      message: `${withoutRate.length} compra(s) sem taxa utilizável (vazia ou acima de ${MAX_PLAUSIBLE_RATE}% a.a.): o carrego projetado não as considera.`,
    });
  }
  if (after.carryCoveragePct < 50) {
    alerts.push({
      id: 'carrego_pouca_cobertura',
      level: 'info',
      message: `O carrego médio cobre só ${br(after.carryCoveragePct, 0)}% da carteira: parte dos papéis não declara taxa utilizável.`,
    });
  }

  return {
    before,
    after,
    netCashImpact: projection.cashDelta,
    netWorthBefore: netWorth,
    netWorthAfter: projection.netWorth,
    complianceBefore,
    complianceAfter,
    newBreaches,
    curedBreaches,
    alerts,
  };
}

/**
 * Bloqueantes para a esteira (regra 7 do pacote): regras bloqueantes violadas depois da
 * operação, mais um se houver alerta bloqueante (caixa negativo).
 */
export function pretradeCounts(simulation: PretradeSimulation): {
  blocking: number;
  warnings: number;
  newBreaches: number;
} {
  const blockingRules = simulation.complianceAfter.filter(
    (c) => !c.ok && c.severity === 'bloqueante',
  ).length;
  const blockingAlert = simulation.alerts.some(
    (a) => a.level === 'bloqueante' && !a.id.startsWith('breach:'),
  );
  return {
    blocking: blockingRules + (blockingAlert ? 1 : 0),
    warnings: simulation.alerts.filter((a) => a.level === 'alerta').length,
    newBreaches: simulation.newBreaches.length,
  };
}

/* ----------------------------------- impacto congelado ----------------------------------- */

export interface FrozenMetric {
  label: string;
  before: number;
  after: number;
  unit: 'pp' | '%' | 'anos';
}

export interface FrozenCheck {
  name: string;
  source: string;
  severity: string;
  limitPct: number;
  direction: 'max' | 'min';
  before: number;
  after: number;
  okAfter: boolean;
}

/**
 * O retrato do impacto no momento da decisão. Reabrir a ata um ano depois não reconstrói o
 * enquadramento daquele dia, porque a carteira mudou: congelar torna a ata autossuficiente.
 */
export interface FrozenImpact {
  baseDate: string | null;
  frozenAt: string;
  engineVersion: string;
  netWorthBefore: number;
  netWorthAfter: number;
  netCashImpact: number;
  metrics: FrozenMetric[];
  compliance: FrozenCheck[];
  alerts: PretradeAlert[];
}

export function freezeImpact(
  simulation: PretradeSimulation,
  baseDate: string | null,
  now: Date,
): FrozenImpact {
  const { before, after } = simulation;
  const beforeByRule = new Map(simulation.complianceBefore.map((c) => [ruleKey(c), c.actual]));
  return {
    baseDate,
    frozenAt: now.toISOString(),
    engineVersion: PRETRADE_ENGINE_VERSION,
    netWorthBefore: simulation.netWorthBefore,
    netWorthAfter: simulation.netWorthAfter,
    netCashImpact: simulation.netCashImpact,
    metrics: [
      { label: 'Caixa', before: before.cashPct, after: after.cashPct, unit: 'pp' },
      {
        label: 'Maior emissor',
        before: before.largestIssuerPct,
        after: after.largestIssuerPct,
        unit: 'pp',
      },
      { label: 'Top 5 emissores', before: before.top5Pct, after: after.top5Pct, unit: 'pp' },
      { label: 'Carrego médio', before: before.carryPct, after: after.carryPct, unit: '%' },
      {
        label: 'Prazo médio',
        before: before.durationYears,
        after: after.durationYears,
        unit: 'anos',
      },
    ],
    compliance: simulation.complianceAfter.map((c) => ({
      name: c.name,
      source: RULE_SOURCE_LABELS[c.source],
      severity: c.severity,
      limitPct: c.limitPct,
      direction: c.direction,
      before: beforeByRule.get(ruleKey(c)) ?? c.actual,
      after: c.actual,
      okAfter: c.ok,
    })),
    alerts: simulation.alerts,
  };
}

/** Lê o impacto gravado com desconfiança: coluna JSON, dado antigo, dado de fora. */
export function normalizeImpact(raw: unknown): FrozenImpact | null {
  if (!raw || typeof raw !== 'object') return null;
  const impact = raw as Partial<FrozenImpact>;
  if (!Array.isArray(impact.metrics)) return null;
  const metrics: unknown[] = impact.metrics;
  const compliance: unknown[] = Array.isArray(impact.compliance) ? impact.compliance : [];
  const alerts: unknown[] = Array.isArray(impact.alerts) ? impact.alerts : [];
  const named = (item: unknown, key: string) =>
    !!item &&
    typeof item === 'object' &&
    typeof (item as Record<string, unknown>)[key] === 'string';
  return {
    baseDate: typeof impact.baseDate === 'string' ? impact.baseDate : null,
    frozenAt: typeof impact.frozenAt === 'string' ? impact.frozenAt : '',
    engineVersion: typeof impact.engineVersion === 'string' ? impact.engineVersion : '',
    netWorthBefore: Number(impact.netWorthBefore) || 0,
    netWorthAfter: Number(impact.netWorthAfter) || 0,
    netCashImpact: Number(impact.netCashImpact) || 0,
    metrics: metrics.filter((m) => named(m, 'label')) as FrozenMetric[],
    compliance: compliance.filter((c) => named(c, 'name')) as FrozenCheck[],
    alerts: alerts.filter((a) => named(a, 'message')) as PretradeAlert[],
  };
}
