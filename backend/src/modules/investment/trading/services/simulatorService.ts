import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import type { ManagerScope } from '@shared/domain/managerScope';
import { profileOfType } from '@shared/domain/compliance/policy';
import {
  effectiveRules,
  ruleTemplates,
  type ComplianceRule,
  type RuleKind,
  type RuleSeverity,
  type RuleSource,
} from '@shared/domain/complianceRules';
import { largestHolder } from '@shared/domain/liquidity/liquidity';
import { addDays } from '@shared/domain/liquidity/cashProjection';
import { redemptionHorizon, type DayCount } from '@shared/domain/liquidity/terms';
import { CATEGORY_SEGMENTS, SEGMENT_LABELS, SEGMENTS } from '@shared/domain/segments';
import { AppError } from '@shared/errors';

import * as sim from '../repositories/simulatorRepository';
import * as trading from '../repositories/tradingRepository';
import {
  simulateOperation,
  stressShocks,
  type SimFlow,
  type SimLine,
  type SimTrade,
  type Simulation,
} from '../utils/simulator';

/**
 * O pré-trade 1.1.0 com as entradas reais do fundo: a carteira-base da subclasse e a das outras
 * subclasses, as regras cadastradas (sobre os modelos do perfil), os perfis de liquidez, os prazos e
 * a fila de resgates, o maior cotista e os cenários de stress vigentes. Serve à etapa de
 * pré-trade da esteira, ao impacto da ata e ao Simulador (Trading › Simulador).
 */

const classNotFound = () =>
  new AppError('Subclasse não encontrada.', 404, { code: 'CLASSE_NAO_ENCONTRADA' });
const noBase = () =>
  new AppError(
    'A subclasse não tem carteira até a data: sem a carteira-base, o pré-trade não roda.',
    409,
    { code: 'SEM_CARTEIRA_BASE' },
  );
const scenarioNotFound = () =>
  new AppError('Cenário não encontrado.', 404, { code: 'CENARIO_NAO_ENCONTRADO' });

const parseRate = (value: unknown): number | null => {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

const toSimLines = (base: trading.BasePosition, classId: string): SimLine[] =>
  base.lines.map((l) => ({
    classId,
    block: l.block,
    description: l.description,
    isin: l.isin,
    code: l.code,
    issuerCnpj: l.issuerCnpj,
    indexer: l.indexer,
    marketValue: l.marketValue,
    exposure: l.exposure,
    instrumentId: l.instrumentId,
    maturity: l.maturity,
    hasRepo: l.hasRepo,
    rate: parseRate(l.fields.coupom),
  }));

const dayCountOf = (value: string | null): DayCount | null =>
  value === 'uteis' || value === 'corridos' ? value : null;

export interface SimulationRun {
  simulation: Simulation;
  fund: sim.SimFund;
  base: trading.BasePosition;
  basis: 'classe' | 'fundo';
  profile: string;
  warnings: { kind: string; text: string }[];
}

/**
 * Roda o pré-trade sobre a carteira-base da subclasse (`base`) e as das outras subclasses do fundo até
 * a mesma data. As operações e os fluxos são da subclasse.
 */
export async function runOn(input: {
  fundId: string;
  classId: string;
  base: trading.BasePosition;
  trades: SimTrade[];
  flows: SimFlow[];
  today: string;
  now: Date;
}): Promise<SimulationRun> {
  const fund = await sim.fundOf(input.fundId, input.now);
  if (!fund) throw classNotFound();
  const asOf = input.base.date;
  const others = (await trading.fundBasePositions(input.fundId, asOf)).filter(
    (b) => b.classId && b.classId !== input.classId,
  );
  const portfolios = [{ classId: input.classId, base: input.base }].concat(
    others.map((b) => ({ classId: b.classId as string, base: b })),
  );
  const lines = portfolios.flatMap((p) => toSimLines(p.base, p.classId));

  const [instruments, setting, stored, profiles, queue, holdings, scenarios] = await Promise.all([
    sim.instrumentInfos([
      ...lines.map((l) => l.instrumentId),
      ...input.trades.map((t) => t.instrumentId),
    ]),
    sim.complianceSetting(input.fundId),
    sim.rulesOf(input.fundId, asOf),
    sim.liquidityProfiles(asOf),
    sim.queuedRedemptions(input.fundId, asOf),
    sim.shareholderHoldings(input.fundId, asOf),
    sim.stressScenariosAt(asOf),
  ]);
  const issuerNames = await sim.issuerNames([
    ...lines.map((l) => l.issuerCnpj),
    ...[...instruments.values()].map((i) => i.issuerCnpj),
  ]);

  const basis = (setting?.basis ?? 'classe') as 'classe' | 'fundo';
  const profile = setting?.profile ?? profileOfType(fund.typeCode);
  const registered: ComplianceRule[] = stored
    .filter((r) =>
      basis === 'fundo' ? r.classId === null : r.classId === null || r.classId === input.classId,
    )
    .map((r) => ({
      id: r.id,
      name: r.name,
      kind: r.kind as RuleKind,
      target: r.target,
      limitPct: Number(r.limitPct),
      direction: r.direction as 'max' | 'min',
      severity: r.severity as RuleSeverity,
      source: r.source as RuleSource,
      active: true,
    }));
  const rules = effectiveRules(ruleTemplates(profile), registered);

  const horizonDays = redemptionHorizon({
    asOf,
    quotaDays: fund.redemptionQuotaDays,
    settlementDays: fund.redemptionSettlementDays,
    dayCount: dayCountOf(fund.termsDayCount),
  });
  const queuedAmount =
    horizonDays === null
      ? 0
      : queue
          .filter((r) => r.settlementDate <= addDays(input.today, horizonDays))
          .reduce((s, r) => s + Math.abs(r.amount), 0);
  const holder = largestHolder(
    holdings,
    portfolios.map((p) => ({
      classId: p.classId,
      quotaValue: p.base.quotaValue,
      quotaCount: p.base.quotaCount,
    })),
  );

  const simulation = simulateOperation({
    classId: input.classId,
    lines,
    classNetAssets: new Map(portfolios.map((p) => [p.classId, p.base.netAssets])),
    complianceBase: {
      classIds: basis === 'fundo' ? portfolios.map((p) => p.classId) : [input.classId],
      skipIntraFund: basis === 'fundo',
    },
    instruments,
    issuerNames,
    rules,
    liquidity: {
      profiles,
      condominium: fund.condominium,
      horizonDays,
      queuedAmount,
      largestHolder: holder,
    },
    scenarios: scenarios.map((s) => ({ id: s.id, name: s.name, shocks: stressShocks(s.shocks) })),
    trades: input.trades,
    flows: input.flows,
    asOf,
    today: input.today,
  });

  const warnings: { kind: string; text: string }[] = [];
  const stale = others.filter((b) => b.date < asOf);
  if (stale.length > 0) {
    warnings.push({
      kind: 'classe_defasada',
      text: `${stale.length} outra(s) subclasse(s) do fundo com carteira mais antiga que a data-base entraram na liquidez e no risco.`,
    });
  }
  const missing = fund.classes.filter((c) => !portfolios.some((p) => p.classId === c.classId));
  if (missing.length > 0) {
    warnings.push({
      kind: 'classe_sem_carteira',
      text: `Sem carteira até a data-base: ${missing.map((c) => c.className).join(', ')}.`,
    });
  }
  return { simulation, fund, base: input.base, basis, profile, warnings };
}

/* ------------------------------------ o Simulador ------------------------------------ */

export interface TradeBody {
  lado: 'compra' | 'venda';
  instrumento_id: string | null;
  descricao: string | null;
  segmento: (typeof SEGMENTS)[number] | null;
  emissor_cnpj: string | null;
  indexador: string | null;
  valor: number | null;
  quantidade: number | null;
  preco: number | null;
  taxa: number | null;
  vencimento: string | null;
  prazo_liquidez_dias: number | null;
}
export interface FlowBody {
  tipo: 'captacao' | 'resgate';
  valor: number;
  data: string | null;
}

const toTrade = (t: TradeBody): SimTrade => ({
  side: t.lado,
  instrumentId: t.instrumento_id,
  description: t.descricao ?? '',
  segment: t.segmento,
  issuerCnpj: t.emissor_cnpj,
  indexer: t.indexador,
  amount: t.valor ?? 0,
  quantity: t.quantidade,
  unitPrice: t.preco,
  rate: t.taxa,
  maturity: t.vencimento,
  liquidityDays: t.prazo_liquidez_dias,
});

async function classAndBase(classId: string, date: string | null, now: Date, scope?: ManagerScope) {
  const info = await trading.classInfo(classId);
  if (!info) throw classNotFound();
  if (scope) await assertFundsInScope(scope, [info.fundId]);
  const base = await trading.latestBasePosition(classId, date ?? dayInSaoPaulo(now));
  return { info, base };
}

export const simulatorService = {
  /** A subclasse, a carteira-base e o que se pode operar. */
  async context(classId: string, date: string | null, now = new Date(), scope?: ManagerScope) {
    const { info, base } = await classAndBase(classId, date, now, scope);
    const [setting, fund, options] = await Promise.all([
      sim.complianceSetting(info.fundId),
      sim.fundOf(info.fundId, now),
      sim.instrumentOptions(),
    ]);
    const held = new Map<string, number>();
    for (const l of base?.lines ?? []) {
      if (l.instrumentId && l.marketValue > 0) {
        held.set(l.instrumentId, (held.get(l.instrumentId) ?? 0) + l.marketValue);
      }
    }
    const heldInfo = await sim.instrumentInfos([...held.keys()]);
    return {
      info,
      base,
      basis: setting?.basis ?? 'classe',
      profile: setting?.profile ?? profileOfType(fund?.typeCode ?? null),
      held: [...held.entries()]
        .map(([id, value]) => {
          const i = heldInfo.get(id);
          return {
            id,
            name: i?.name ?? id,
            segment: i ? (CATEGORY_SEGMENTS[i.category] ?? null) : null,
            value,
          };
        })
        .sort((a, b) => b.value - a.value),
      instruments: options.map((o) => ({
        id: o.instrumentId,
        name: o.name,
        category: o.category,
        segment: CATEGORY_SEGMENTS[o.category] ?? null,
      })),
      segments: SEGMENTS.map((id) => ({ id, name: SEGMENT_LABELS[id] })),
    };
  },

  /** Simula sem gravar nada. */
  async run(
    classId: string,
    date: string | null,
    trades: TradeBody[],
    flows: FlowBody[],
    now = new Date(),
    scope?: ManagerScope,
  ) {
    if (trades.some((t) => t.lado === 'venda' && !t.instrumento_id)) {
      throw new AppError('Venda só de ativo da carteira: escolha o ativo.', 400, {
        code: 'VENDA_SEM_ATIVO',
      });
    }
    const { info, base } = await classAndBase(classId, date, now, scope);
    if (!base) throw noBase();
    return runOn({
      fundId: info.fundId,
      classId,
      base,
      trades: trades.map(toTrade),
      flows: flows.map((f) => ({ kind: f.tipo, amount: f.valor, date: f.data })),
      today: dayInSaoPaulo(now),
      now,
    });
  },

  /** Os cenários salvos: com escopo, só os dos fundos que ele alcança (e a subclasse pedida). */
  async scenarios(classId: string | null, scope?: ManagerScope) {
    if (scope && classId) {
      const info = await trading.classInfo(classId);
      if (info) await assertFundsInScope(scope, [info.fundId]);
    }
    const allowed = scope && !classId ? await fundIdsInScope(scope) : null;
    const rows = await sim.listScenarios(classId, allowed ? [...allowed] : undefined);
    const [people, labels] = await Promise.all([
      trading.userNames(rows.flatMap((r) => [r.createdBy ?? '', r.updatedBy ?? ''])),
      Promise.all([...new Set(rows.map((r) => r.classId))].map((id) => trading.classInfo(id))),
    ]);
    const byClass = new Map(labels.filter((l) => l !== null).map((l) => [l.classId, l]));
    return { rows, people, byClass };
  },

  async createScenario(
    input: {
      classId: string;
      name: string;
      note: string | null;
      trades: TradeBody[];
      flows: FlowBody[];
    },
    by: string | null,
    scope?: ManagerScope,
  ) {
    const info = await trading.classInfo(input.classId);
    if (!info) throw classNotFound();
    if (scope) await assertFundsInScope(scope, [info.fundId]);
    return sim.createScenario({ ...input, fundId: info.fundId, by });
  },

  async updateScenario(
    id: string,
    patch: { name?: string; note?: string | null; trades?: TradeBody[]; flows?: FlowBody[] },
    by: string | null,
    now = new Date(),
    scope?: ManagerScope,
  ) {
    const row = await sim.findScenario(id);
    if (!row) throw scenarioNotFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    if (row.archivedAt) {
      throw new AppError('O cenário está arquivado.', 409, { code: 'CENARIO_ARQUIVADO' });
    }
    await sim.updateScenario(id, patch, by, now);
    return id;
  },

  async archiveScenario(id: string, by: string | null, now = new Date(), scope?: ManagerScope) {
    const row = await sim.findScenario(id);
    if (!row) throw scenarioNotFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    if (row.archivedAt) {
      throw new AppError('O cenário já está arquivado.', 409, { code: 'CENARIO_ARQUIVADO' });
    }
    await sim.archiveScenario(id, by, now);
    return id;
  },
};
