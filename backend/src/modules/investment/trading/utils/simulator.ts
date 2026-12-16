import {
  evaluateRules,
  RULE_SOURCE_LABELS,
  type ComplianceRule,
  type RuleCheck,
} from '@shared/domain/complianceRules';
import {
  liquidationCurve,
  liquidWithin,
  redemptionCoverage,
  toPositions,
  type LiquidityProfile,
  type RedemptionCoverage,
} from '@shared/domain/liquidity/liquidity';
import {
  DEFAULT_PARTICIPATION_PCT,
  STEPS,
  STRESS_REDEMPTION_PCT,
} from '@shared/domain/liquidity/policy';
import { buildPositions, type PortfolioLine } from '@shared/domain/portfolioPositions';
import {
  BLOCK_CATEGORIES,
  STRESS_CATEGORIES,
  type StressCategory,
} from '@shared/domain/risk/policy';
import { applyStress, concentration, type StressPosition } from '@shared/domain/risk/risk';
import { BLOCK_SEGMENTS, CATEGORY_SEGMENTS, type Segment } from '@shared/domain/segments';

import {
  isPlausibleRate,
  MAX_PLAUSIBLE_RATE,
  portfolioMetrics,
  tradeValue,
  type FrozenCoverage,
  type FrozenImpact,
  type PretradeAlert,
  type PretradeMetrics,
  type PretradePosition,
} from './pretrade';

/**
 * O pré-trade 1.1.0 (decisões do usuário de 15/11/2026): a carteira projetada é avaliada pelos
 * mesmos motores do Controle — as regras cadastradas do fundo (Enquadramento), a curva e a
 * cobertura de resgate (Liquidez), a concentração e o stress (Risco) —, antes e depois das
 * operações e dos fluxos simulados. Puro. É o motor da etapa de pré-trade da esteira, do impacto
 * da ata e do Simulador.
 *
 * A projeção é feita nas linhas da carteira, o formato que os três motores leem:
 * - compra acrescenta uma linha (do instrumento do cadastro, ou de um ativo livre) e tira do caixa;
 * - venda reduz, na proporção, as linhas do instrumento na subclasse e entra no caixa; vender mais do
 *   que a subclasse tem é bloqueante, e a venda fica limitada ao que há;
 * - captação soma caixa e PL; resgate tira caixa e PL;
 * - o caixa da subclasse continua numa linha só (regra 26 do pacote esteira-e-comite).
 */
export const SIMULATOR_ENGINE_VERSION = '1.1.0';

const EPSILON = 1e-6;

/** A linha da carteira com o que os três motores leem. */
export interface SimLine extends PortfolioLine {
  classId: string;
  maturity: string | null;
  hasRepo: boolean;
  /** Taxa (% a.a.) declarada no arquivo; nem sempre é taxa (ver `isPlausibleRate`). */
  rate: number | null;
  /** Ativo livre: o prazo, em dias, para virar caixa (entra como prazo de resgate). */
  liquidityDays?: number | null;
}

export interface SimInstrument {
  name: string;
  category: string;
  issuerCnpj: string | null;
}

export interface SimTrade {
  side: 'compra' | 'venda';
  /** O instrumento do cadastro; nulo no ativo livre (só na compra). */
  instrumentId: string | null;
  description: string;
  /** O segmento do ativo livre; o do instrumento vem da categoria do cadastro. */
  segment: Segment | null;
  issuerCnpj: string | null;
  indexer: string | null;
  amount: number;
  quantity?: number | null;
  unitPrice?: number | null;
  rate?: number | null;
  maturity?: string | null;
  liquidityDays?: number | null;
}

export interface SimFlow {
  kind: 'captacao' | 'resgate';
  amount: number;
  /** A data de liquidação do resgate; nula = dentro do prazo. */
  date: string | null;
}

export interface SimScenario {
  id: string;
  name: string;
  shocks: Partial<Record<StressCategory, number>>;
}

export interface SimInput {
  /** A subclasse que opera: as operações e os fluxos são dela. */
  classId: string;
  /** As linhas do fundo (todas as subclasses com carteira), cada uma com a sua subclasse. */
  lines: SimLine[];
  /** PL de cada subclasse na carteira-base. */
  classNetAssets: Map<string, number>;
  /** A base das regras: as subclasses avaliadas e se a cota do próprio fundo sai. */
  complianceBase: { classIds: string[]; skipIntraFund: boolean };
  instruments: Map<string, SimInstrument>;
  issuerNames: Map<string, string>;
  rules: ComplianceRule[];
  liquidity: {
    profiles: Map<string, LiquidityProfile>;
    condominium: string | null;
    /** Prazo de resgate em dias corridos; nulo sem prazos no cadastro. */
    horizonDays: number | null;
    /** A fila prevista que liquida no prazo. */
    queuedAmount: number;
    largestHolder: { amount: number; complete: boolean } | null;
  };
  scenarios: SimScenario[];
  trades: SimTrade[];
  flows: SimFlow[];
  /** Data da carteira-base. */
  asOf: string;
  today: string;
}

export interface Oversold {
  instrumentId: string;
  label: string;
  requested: number;
  available: number;
}

/** O retrato de uma carteira (antes ou depois). */
export interface SimState {
  netAssets: number;
  complianceNetAssets: number;
  checks: RuleCheck[];
  metrics: PretradeMetrics;
  curve: { days: number; pct: number }[];
  coverage: RedemptionCoverage;
  hhiIssuer: number | null;
  stress: { id: string; name: string; pnl: number; pctNetAssets: number }[];
  warnings: { kind: string; text: string }[];
}

export interface Simulation {
  before: SimState;
  after: SimState;
  netCashImpact: number;
  newBreaches: RuleCheck[];
  curedBreaches: RuleCheck[];
  oversold: Oversold[];
  alerts: PretradeAlert[];
  counts: { blocking: number; warnings: number; newBreaches: number };
}

/* ------------------------------------ projeção ------------------------------------ */

/** O bloco do arquivo que dá o segmento do ativo livre (o inverso da tabela de segmentos). */
export function blockOfSegment(segment: Segment): string {
  const found = Object.entries(BLOCK_SEGMENTS).find(([, s]) => s === segment);
  return found ? found[0] : 'titprivado';
}

const isCash = (line: SimLine) => BLOCK_SEGMENTS[line.block] === 'caixa';

export function projectLines(input: {
  classId: string;
  lines: SimLine[];
  classNetAssets: Map<string, number>;
  instruments: Map<string, SimInstrument>;
  trades: SimTrade[];
  flows: SimFlow[];
}): {
  lines: SimLine[];
  classNetAssets: Map<string, number>;
  cashDelta: number;
  oversold: Oversold[];
  /** Vendas de ativo sem cadastro: medidas como linha negativa, sem conferir o que há. */
  unmatched: string[];
} {
  const lines = input.lines.map((l) => ({ ...l }));
  const oversold: Oversold[] = [];
  const unmatched: string[] = [];
  let cashDelta = 0;

  for (const trade of input.trades) {
    const value = Math.abs(tradeValue({ ...trade, segment: 'caixa', issuer: null }));
    if (trade.side === 'compra') {
      const info = trade.instrumentId ? input.instruments.get(trade.instrumentId) : undefined;
      const segment = trade.segment ?? (info ? CATEGORY_SEGMENTS[info.category] : null);
      lines.push({
        classId: input.classId,
        block: blockOfSegment(segment ?? 'credito_privado'),
        description: info?.name ?? trade.description,
        isin: null,
        code: null,
        issuerCnpj: trade.issuerCnpj ?? info?.issuerCnpj ?? null,
        indexer: trade.indexer,
        marketValue: value,
        exposure: 'propria',
        instrumentId: trade.instrumentId,
        maturity: trade.maturity ?? null,
        hasRepo: false,
        rate: trade.rate ?? null,
        liquidityDays: trade.instrumentId ? null : (trade.liquidityDays ?? null),
      });
      cashDelta -= value;
      continue;
    }
    if (!trade.instrumentId) {
      // Venda de ativo sem cadastro (só na esteira): como no motor 1.0.0, uma linha negativa.
      lines.push({
        classId: input.classId,
        block: blockOfSegment(trade.segment ?? 'credito_privado'),
        description: trade.description,
        isin: null,
        code: null,
        issuerCnpj: trade.issuerCnpj,
        indexer: trade.indexer,
        marketValue: -value,
        exposure: 'propria',
        instrumentId: null,
        maturity: trade.maturity ?? null,
        hasRepo: false,
        rate: null,
      });
      unmatched.push(trade.description);
      cashDelta += value;
      continue;
    }
    // Venda: só do que a subclasse tem, na proporção de cada linha do instrumento.
    const held = lines.filter(
      (l) =>
        l.classId === input.classId &&
        l.instrumentId === trade.instrumentId &&
        l.marketValue > EPSILON,
    );
    const available = held.reduce((s, l) => s + l.marketValue, 0);
    const sold = Math.min(value, available);
    if (value > available + 0.005) {
      oversold.push({
        instrumentId: trade.instrumentId ?? '',
        label: held[0]?.description ?? trade.description,
        requested: value,
        available,
      });
    }
    if (available > EPSILON) {
      const factor = 1 - sold / available;
      for (const l of held) l.marketValue *= factor;
    }
    cashDelta += sold;
  }

  let flowDelta = 0;
  for (const flow of input.flows) {
    flowDelta += (flow.kind === 'captacao' ? 1 : -1) * Math.abs(flow.amount);
  }
  cashDelta += flowDelta;

  const cash = lines.find((l) => l.classId === input.classId && isCash(l));
  if (cash) {
    cash.marketValue += cashDelta;
  } else if (Math.abs(cashDelta) > EPSILON) {
    lines.push({
      classId: input.classId,
      block: 'caixa',
      description: 'Caixa',
      isin: null,
      code: null,
      issuerCnpj: null,
      indexer: null,
      marketValue: cashDelta,
      exposure: 'propria',
      instrumentId: null,
      maturity: null,
      hasRepo: false,
      rate: null,
    });
  }
  const classNetAssets = new Map(input.classNetAssets);
  classNetAssets.set(input.classId, (classNetAssets.get(input.classId) ?? 0) + flowDelta);
  return { lines, classNetAssets, cashDelta, oversold, unmatched };
}

/* ------------------------------------ avaliação ------------------------------------ */

const isStressCategory = (value: string): value is StressCategory =>
  (STRESS_CATEGORIES as readonly string[]).includes(value);

/** Os choques de um cenário, como vieram do banco (JSON), sem o que não é categoria. */
export function stressShocks(raw: unknown): Partial<Record<StressCategory, number>> {
  const out: Partial<Record<StressCategory, number>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isStressCategory(k) && typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

/** As posições do pré-trade (com taxa e vencimento), pelo mesmo critério de segmento e emissor. */
function pretradePositions(lines: SimLine[], instruments: Map<string, SimInstrument>) {
  const positions: PretradePosition[] = [];
  for (const line of lines) {
    const info = line.instrumentId ? instruments.get(line.instrumentId) : undefined;
    const segment = (info && CATEGORY_SEGMENTS[info.category]) ?? BLOCK_SEGMENTS[line.block];
    if (!segment) continue;
    const key = line.instrumentId ?? `linha:${line.isin ?? line.code ?? line.description}`;
    positions.push({
      segment,
      description: info?.name ?? line.description,
      issuer: segment === 'fundos' ? `cota:${key}` : (info?.issuerCnpj ?? line.issuerCnpj),
      indexer: line.indexer,
      marketValue: line.marketValue,
      rate: line.rate,
      maturity: line.maturity,
    });
  }
  return positions;
}

function evaluateState(
  input: SimInput,
  lines: SimLine[],
  classNetAssets: Map<string, number>,
  queuedAmount: number,
): SimState {
  const fundNetAssets = [...classNetAssets.values()].reduce((s, v) => s + v, 0);
  const warnings: { kind: string; text: string }[] = [];

  // Enquadramento: a base da configuração (a subclasse, ou o fundo sem a cota do próprio fundo).
  const baseLines = lines.filter((l) => input.complianceBase.classIds.includes(l.classId));
  const complianceNetAssets = input.complianceBase.classIds.reduce(
    (s, id) => s + (classNetAssets.get(id) ?? 0),
    0,
  );
  const built = buildPositions(baseLines, input.instruments, input.issuerNames, {
    skipIntraFund: input.complianceBase.skipIntraFund,
  });
  const checks = evaluateRules(input.rules, built.positions, complianceNetAssets);
  const metrics = portfolioMetrics(
    pretradePositions(
      baseLines.filter(
        (l) => !(input.complianceBase.skipIntraFund && l.exposure === 'participacao_intra_fundo'),
      ),
      input.instruments,
    ),
    complianceNetAssets,
    input.today,
  );
  if (built.unknownBlocks.length > 0) {
    warnings.push({
      kind: 'bloco_desconhecido',
      text: `Linhas de bloco fora da tabela de segmentos ficaram de fora: ${built.unknownBlocks.join(', ')}.`,
    });
  }

  // Liquidez e risco: o fundo, sem a cota de uma subclasse do próprio fundo (é passivo).
  const own = lines.filter((l) => l.exposure !== 'participacao_intra_fundo');
  const liquidityPositions = toPositions(own, input.instruments, input.liquidity.profiles).map(
    (p, index) =>
      own[index].liquidityDays != null
        ? { ...p, kind: 'cota' as const, redemptionDays: own[index].liquidityDays ?? null }
        : p,
  );
  const curve = liquidationCurve({
    positions: liquidityPositions,
    netAssets: fundNetAssets,
    asOf: input.asOf,
    participationPct: DEFAULT_PARTICIPATION_PCT,
  });
  const coverage = redemptionCoverage({
    condominium: input.liquidity.condominium,
    horizonDays: input.liquidity.horizonDays,
    stressPct: STRESS_REDEMPTION_PCT,
    queuedAmount,
    largestHolder: input.liquidity.largestHolder,
    curve,
  });
  const totalAssets = curve.totalAssets;
  const curvePoints = STEPS.map((days) => ({
    days,
    pct: totalAssets > 0 ? (liquidWithin(curve, days) / totalAssets) * 100 : 0,
  }));

  const fundBuilt = buildPositions(own, input.instruments, input.issuerNames, {
    skipIntraFund: true,
  });
  const conc = fundNetAssets > 0 ? concentration(fundBuilt.positions, fundNetAssets) : null;
  const stressPositions: StressPosition[] = own.map((line, index) => {
    const info = line.instrumentId ? input.instruments.get(line.instrumentId) : undefined;
    const category =
      info && isStressCategory(info.category)
        ? info.category
        : (BLOCK_CATEGORIES[line.block] ?? null);
    return {
      key: line.instrumentId ?? `linha:${index}`,
      label: info?.name ?? line.description,
      category,
      // O simulador só lê o resultado total; a abertura por classe de ativo é do Risco.
      assetClass: null,
      marketValue: line.marketValue,
    };
  });
  const stress = input.scenarios.map((s) => {
    const r = applyStress(stressPositions, s.shocks, fundNetAssets);
    return { id: s.id, name: s.name, pnl: r.pnl, pctNetAssets: r.pctNetAssets };
  });
  if (conc && conc.withoutIssuer.count > 0) {
    warnings.push({
      kind: 'sem_emissor',
      text: `${conc.withoutIssuer.count} ativo(s) sem emissor no cadastro ficaram fora da concentração e da regra por emissor.`,
    });
  }

  return {
    netAssets: fundNetAssets,
    complianceNetAssets,
    checks,
    metrics,
    curve: curvePoints,
    coverage,
    hhiIssuer: conc ? conc.hhiIssuer : null,
    stress,
    warnings,
  };
}

const ruleKey = (c: RuleCheck) => `${c.id}|${c.kind}|${c.target ?? ''}`;
const br = (value: number, digits: number): string =>
  value.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const brl = (value: number): string =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Os resgates simulados que liquidam dentro do prazo de resgate do fundo. */
export function simulatedRedemptions(flows: SimFlow[], today: string, horizonDays: number | null) {
  if (horizonDays === null) return 0;
  const limit = new Date(Date.parse(`${today}T00:00:00Z`) + horizonDays * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return flows
    .filter((f) => f.kind === 'resgate' && (f.date === null || f.date <= limit))
    .reduce((s, f) => s + Math.abs(f.amount), 0);
}

export function simulateOperation(input: SimInput): Simulation {
  const projection = projectLines(input);
  const before = evaluateState(
    input,
    input.lines,
    input.classNetAssets,
    input.liquidity.queuedAmount,
  );
  const after = evaluateState(
    input,
    projection.lines,
    projection.classNetAssets,
    input.liquidity.queuedAmount +
      simulatedRedemptions(input.flows, input.today, input.liquidity.horizonDays),
  );

  const beforeByRule = new Map(before.checks.map((c) => [ruleKey(c), c]));
  const newBreaches = after.checks.filter(
    (c) => !c.ok && beforeByRule.get(ruleKey(c))?.ok !== false,
  );
  const curedBreaches = after.checks.filter(
    (c) => c.ok && beforeByRule.get(ruleKey(c))?.ok === false,
  );

  const alerts: PretradeAlert[] = [];
  for (const o of projection.oversold) {
    alerts.push({
      id: `venda_acima:${o.instrumentId}`,
      level: 'bloqueante',
      message: `A venda de ${o.label} (${brl(o.requested)}) passa do que a subclasse tem na carteira-base (${brl(o.available)}): a simulação vendeu só o que há.`,
    });
  }
  if (projection.unmatched.length > 0) {
    alerts.push({
      id: 'venda_sem_cadastro',
      level: 'alerta',
      message: `${projection.unmatched.length} venda(s) de ativo sem cadastro: medidas como linha negativa, sem conferir quanto a subclasse tem.`,
    });
  }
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
  if (after.metrics.cashPct < 0) {
    alerts.push({
      id: 'caixa_negativo',
      level: 'bloqueante',
      message: `A operação deixa o caixa em ${br(after.metrics.cashPct, 1)}% do PL: não há dinheiro para liquidá-la.`,
    });
  }
  if (before.coverage.ok !== false && after.coverage.ok === false) {
    alerts.push({
      id: 'cobertura_insuficiente',
      level: 'alerta',
      message: `A cobertura de resgate passa a insuficiente: o liquidável no prazo (${brl(after.coverage.available)}) não paga o exigido (${brl(after.coverage.required)}).`,
    });
  }
  const withoutRate = input.trades.filter((t) => t.side === 'compra' && !isPlausibleRate(t.rate));
  if (withoutRate.length) {
    alerts.push({
      id: 'sem_taxa',
      level: 'info',
      message: `${withoutRate.length} compra(s) sem taxa utilizável (vazia ou acima de ${MAX_PLAUSIBLE_RATE}% a.a.): o carrego projetado não as considera.`,
    });
  }
  if (after.metrics.carryCoveragePct < 50) {
    alerts.push({
      id: 'carrego_pouca_cobertura',
      level: 'info',
      message: `O carrego médio cobre só ${br(after.metrics.carryCoveragePct, 0)}% da carteira: parte dos papéis não declara taxa utilizável.`,
    });
  }

  const blockingRules = after.checks.filter((c) => !c.ok && c.severity === 'bloqueante').length;
  const blockingAlert = alerts.some((a) => a.level === 'bloqueante' && !a.id.startsWith('breach:'));
  return {
    before,
    after,
    netCashImpact: projection.cashDelta,
    newBreaches,
    curedBreaches,
    oversold: projection.oversold,
    alerts,
    counts: {
      blocking: blockingRules + (blockingAlert ? 1 : 0),
      warnings: alerts.filter((a) => a.level === 'alerta').length,
      newBreaches: newBreaches.length,
    },
  };
}

/* ----------------------------------- impacto congelado ----------------------------------- */

const frozenCoverage = (c: RedemptionCoverage): FrozenCoverage => ({
  status: c.status,
  required: c.required,
  available: c.available,
  ratio: c.ratio,
  ok: c.ok,
});

/** A nota que explica por que a cobertura não foi avaliada (nula quando foi). */
export const coverageNote = (c: RedemptionCoverage): string | null =>
  c.status === 'avaliada' ? null : c.note;

/**
 * O retrato da simulação no momento da decisão (etapa da esteira e ata): reabrir um ano depois
 * não reconstrói aquele dia, porque a carteira mudou.
 */
export function freezeSimulation(
  simulation: Simulation,
  baseDate: string | null,
  now: Date,
): FrozenImpact {
  const { before, after } = simulation;
  const beforeByRule = new Map(before.checks.map((c) => [ruleKey(c), c.actual]));
  return {
    baseDate,
    frozenAt: now.toISOString(),
    engineVersion: SIMULATOR_ENGINE_VERSION,
    netWorthBefore: before.complianceNetAssets,
    netWorthAfter: after.complianceNetAssets,
    netCashImpact: simulation.netCashImpact,
    metrics: [
      { label: 'Caixa', before: before.metrics.cashPct, after: after.metrics.cashPct, unit: 'pp' },
      {
        label: 'Maior emissor',
        before: before.metrics.largestIssuerPct,
        after: after.metrics.largestIssuerPct,
        unit: 'pp',
      },
      {
        label: 'Top 5 emissores',
        before: before.metrics.top5Pct,
        after: after.metrics.top5Pct,
        unit: 'pp',
      },
      {
        label: 'Carrego médio',
        before: before.metrics.carryPct,
        after: after.metrics.carryPct,
        unit: '%',
      },
      {
        label: 'Prazo médio',
        before: before.metrics.durationYears,
        after: after.metrics.durationYears,
        unit: 'anos',
      },
    ],
    compliance: after.checks.map((c) => ({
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
    liquidity: {
      curve: after.curve.map((p, i) => ({
        days: p.days,
        before: before.curve[i]?.pct ?? 0,
        after: p.pct,
      })),
      coverageBefore: frozenCoverage(before.coverage),
      coverageAfter: frozenCoverage(after.coverage),
      note: coverageNote(after.coverage),
    },
    risk: {
      hhiIssuerBefore: before.hhiIssuer,
      hhiIssuerAfter: after.hhiIssuer,
      stress: after.stress.map((s, i) => ({
        id: s.id,
        name: s.name,
        before: before.stress[i]?.pnl ?? 0,
        after: s.pnl,
        beforePct: before.stress[i]?.pctNetAssets ?? 0,
        afterPct: s.pctNetAssets,
      })),
      note: after.stress.length === 0 ? 'Nenhum cenário de stress vigente.' : null,
    },
  };
}
