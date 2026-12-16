/**
 * Motor de viabilidade de novos fundos (ADR 0008: função pura, metodologia versionada). Projeta
 * mês a mês a captação por subclasse, a carteira (vários ativos com rentabilidade própria), o caixa,
 * as perdas e a valorização, as taxas e os custos, a cascata entre as subclasses (sênior →
 * mezanino → subordinada) e a distribuição. Devolve a DRE, o balanço, o fluxo de caixa e os
 * indicadores (retorno por subclasse e TIR).
 *
 * Porta de `lib/product-engine.ts` do sistema anterior (pacote oportunidades), com duas
 * metodologias:
 *
 * - **1.0.0:** igual ao sistema anterior, travada pela simulação real "FIDC High Brave".
 * - **1.1.0:** corrige os quatro defeitos do pacote (decisão do usuário de 16/11/2026):
 *   1. a perda de crédito vale também no FII;
 *   2. o índice de comparação do fundo é o da subclasse de referência (a única ou a sênior), e
 *      não sempre o CDI;
 *   3. a performance incide sobre o resultado depois das demais despesas, com marca d'água
 *      (o excesso negativo de um mês é compensado antes de cobrar de novo);
 *   4. a perda maior que a subordinada passa para a mezanino e depois para a sênior.
 *
 * O que o motor não é: não é DRE da gestora (a taxa de gestão é despesa do fundo), e a carteira é
 * uma alocação percentual reequilibrada todo mês, sem vencimentos.
 */

export const VIABILITY_METHODOLOGIES = ['1.0.0', '1.1.0'] as const;
export type ViabilityMethodology = (typeof VIABILITY_METHODOLOGIES)[number];
export const CURRENT_VIABILITY_METHODOLOGY: ViabilityMethodology = '1.1.0';

export type ProductFundType = 'FIDC' | 'FII';
export type ClassKind = 'senior' | 'mezanino' | 'subordinada' | 'unica';
export type Benchmark = 'CDI' | 'IPCA' | 'PRE';
export type AssetYieldType = 'cdi_plus' | 'ipca_plus' | 'fixed';

export interface ProductClass {
  id: string;
  name: string;
  kind: ClassKind;
  benchmark: Benchmark;
  /** % a.a. acima do índice; no PRE, a taxa absoluta. */
  spread: number;
  initialCapital: number;
  monthlyInflow: number;
  inflowMonths: number;
}

export interface ProductAsset {
  id: string;
  name: string;
  /** Peso relativo na carteira. */
  weight: number;
  yieldType: AssetYieldType;
  /** % a.a. sobre o índice, ou a taxa fixa. */
  spread: number;
  /** Perda (PDD) em % a.a. */
  lossRate: number;
}

export interface ProductAssumptions {
  fundType: ProductFundType;
  horizonMonths: number;
  startDate: string;
  classes: ProductClass[];
  cdiAnnual: number;
  ipcaAnnual: number;
  assets: ProductAsset[];
  /** % do PL investido na carteira; o resto é caixa. */
  allocationPct: number;
  /** % do CDI que o caixa rende. */
  cashYieldPctCdi: number;
  /** Valorização a.a. (%), só no FII. */
  appreciationAnnual: number;
  adminFeeAnnual: number;
  managementFeeAnnual: number;
  custodyFeeAnnual: number;
  performanceFeePct: number;
  performanceBenchmark: Benchmark | 'none';
  auditCostMonthly: number;
  otherCostMonthly: number;
  /** Custo de estruturação, no mês 1. */
  structuringCost: number;
  distributeMonthly: boolean;
  payoutRatioPct: number;
}

export interface ClassMonth {
  id: string;
  name: string;
  kind: ClassKind;
  netAssets: number;
  quota: number;
  quotas: number;
  result: number;
  inflow: number;
  distributed: number;
}

export interface ProjectionMonth {
  month: number;
  date: string;
  inflow: number;
  assetIncome: number;
  cashIncome: number;
  appreciation: number;
  totalIncome: number;
  losses: number;
  financialMargin: number;
  adminExpense: number;
  managementExpense: number;
  custodyExpense: number;
  auditExpense: number;
  otherExpense: number;
  structuringExpense: number;
  performanceExpense: number;
  totalExpense: number;
  netResult: number;
  distributions: number;
  portfolio: number;
  cash: number;
  netAssets: number;
  classes: ClassMonth[];
  /** (mezanino + subordinada) ÷ PL, em %. */
  subordinationPct: number;
  fundIndex: number;
  benchmarkIndex: number;
}

export interface ClassMetrics {
  id: string;
  name: string;
  kind: ClassKind;
  benchmark: Benchmark;
  targetSpread: number;
  finalQuota: number;
  /** Frações. */
  cumulativeReturn: number;
  annualReturn: number;
  benchmarkAnnual: number;
  realizedSpread: number;
  irrAnnual: number;
}

export interface ProjectionSummary {
  methodology: ViabilityMethodology;
  finalNetAssets: number;
  totalInflow: number;
  totalDistributed: number;
  cumulativeReturn: number;
  annualReturn: number;
  /** O índice de comparação do fundo (1.0.0: sempre o CDI). */
  benchmark: Benchmark;
  benchmarkCumulative: number;
  excessReturn: number;
  finalSubordinationPct: number;
  fundIrrAnnual: number;
  classes: ClassMetrics[];
}

export interface ProjectionResult {
  months: ProjectionMonth[];
  summary: ProjectionSummary;
}

const monthlyRate = (annualPct: number): number => Math.pow(1 + annualPct / 100, 1 / 12) - 1;

function benchmarkAnnual(b: Benchmark | 'none', a: ProductAssumptions): number {
  if (b === 'CDI') return a.cdiAnnual;
  if (b === 'IPCA') return a.ipcaAnnual;
  return 0;
}

function assetAnnual(asset: ProductAsset, a: ProductAssumptions): number {
  const base =
    asset.yieldType === 'cdi_plus'
      ? a.cdiAnnual
      : asset.yieldType === 'ipca_plus'
        ? a.ipcaAnnual
        : 0;
  return base + asset.spread;
}

const TIER: Record<ClassKind, number> = { senior: 0, mezanino: 1, unica: 1, subordinada: 2 };

function addMonths(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

/* --------------------------------------- TIR --------------------------------------- */

/** Convenção do sistema anterior: o fluxo do mês i é descontado como do fim do mês i + 1. */
function npv(rate: number, cf: number[]): number {
  let v = 0;
  for (let i = 0; i < cf.length; i++) v += cf[i] / Math.pow(1 + rate, i + 1);
  return v;
}

/** TIR mensal por bisseção; `NaN` sem raiz. */
function irrMonthly(cf: number[]): number {
  let lo = -0.9999;
  let hi = 1.0;
  let flo = npv(lo, cf);
  let fhi = npv(hi, cf);
  if (flo * fhi > 0) {
    hi = 10;
    fhi = npv(hi, cf);
    if (flo * fhi > 0) return NaN;
  }
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fm = npv(mid, cf);
    if (Math.abs(fm) < 1e-7) return mid;
    if (flo * fm < 0) {
      hi = mid;
    } else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

const annualize = (rMonthly: number): number =>
  Number.isFinite(rMonthly) ? Math.pow(1 + rMonthly, 12) - 1 : 0;

/* ------------------------------------- premissas ------------------------------------- */

export function defaultAssumptions(fundType: ProductFundType, today: string): ProductAssumptions {
  const isFidc = fundType === 'FIDC';
  const cls = (
    id: string,
    name: string,
    kind: ClassKind,
    benchmark: Benchmark,
    spread: number,
    initialCapital: number,
  ): ProductClass => ({
    id,
    name,
    kind,
    benchmark,
    spread,
    initialCapital,
    monthlyInflow: 0,
    inflowMonths: 0,
  });
  return {
    fundType,
    horizonMonths: 60,
    startDate: today,
    classes: isFidc
      ? [
          cls('senior', 'Sênior', 'senior', 'CDI', 3, 80_000_000),
          cls('mez', 'Mezanino', 'mezanino', 'CDI', 6, 0),
          cls('sub', 'Subordinada', 'subordinada', 'CDI', 0, 20_000_000),
        ]
      : [cls('unica', 'Classe única', 'unica', 'IPCA', 6, 100_000_000)],
    cdiAnnual: 10.5,
    ipcaAnnual: 4.0,
    assets: isFidc
      ? [
          {
            id: 'a1',
            name: 'Duplicatas pré',
            weight: 55,
            yieldType: 'fixed',
            spread: 20,
            lossRate: 2.5,
          },
          {
            id: 'a2',
            name: 'Recebíveis CDI+',
            weight: 45,
            yieldType: 'cdi_plus',
            spread: 6,
            lossRate: 1.5,
          },
        ]
      : [
          {
            id: 'a1',
            name: 'CRI IPCA+',
            weight: 70,
            yieldType: 'ipca_plus',
            spread: 8,
            lossRate: 0,
          },
          {
            id: 'a2',
            name: 'Cotas de FII',
            weight: 30,
            yieldType: 'ipca_plus',
            spread: 5,
            lossRate: 0,
          },
        ],
    allocationPct: 95,
    cashYieldPctCdi: 100,
    appreciationAnnual: isFidc ? 0 : 2,
    adminFeeAnnual: 0.5,
    managementFeeAnnual: 0.8,
    custodyFeeAnnual: 0.15,
    performanceFeePct: isFidc ? 0 : 20,
    performanceBenchmark: isFidc ? 'none' : 'IPCA',
    auditCostMonthly: 8_000,
    otherCostMonthly: 5_000,
    structuringCost: 150_000,
    distributeMonthly: !isFidc,
    payoutRatioPct: 95,
  };
}

/* -------------------------------------- cascata -------------------------------------- */

interface ClassState {
  def: ProductClass;
  quotas: number;
  quota: number;
  netAssets: number;
  /** Índice de retorno total (com as distribuições). */
  trIndex: number;
  /** Fluxo do cotista por mês: distribuições − captação. */
  cf: number[];
}

const classTargetAnnual = (c: ProductClass, a: ProductAssumptions) =>
  benchmarkAnnual(c.benchmark, a) + c.spread;

function waterfall(
  result: number,
  states: ClassState[],
  a: ProductAssumptions,
  methodology: ViabilityMethodology,
): Map<string, number> {
  const alloc = new Map<string, number>(states.map((s) => [s.def.id, 0]));
  const tiers = [...new Set(states.map((s) => TIER[s.def.kind]))].sort((x, y) => x - y);
  const groupOf = (tier: number) => states.filter((s) => TIER[s.def.kind] === tier);
  const share = (group: ClassState[], amount: number) => {
    const total = group.reduce((sum, s) => sum + Math.max(s.netAssets, 0), 0);
    for (const s of group) {
      const weight = total > 0 ? Math.max(s.netAssets, 0) / total : 1 / group.length;
      alloc.set(s.def.id, (alloc.get(s.def.id) ?? 0) + amount * weight);
    }
  };

  // 1.1.0: a perda é absorvida de baixo para cima, até o PL de cada nível.
  if (methodology === '1.1.0' && result < 0) {
    let loss = -result;
    const bottomUp = [...tiers].reverse();
    bottomUp.forEach((tier, index) => {
      if (loss <= 0) return;
      const group = groupOf(tier);
      const available = group.reduce((sum, s) => sum + Math.max(s.netAssets, 0), 0);
      const last = index === bottomUp.length - 1;
      const absorbed = last ? loss : Math.min(loss, available);
      share(group, -absorbed);
      loss -= absorbed;
    });
    return alloc;
  }

  // A meta da sênior, depois a da mezanino (ou única); a subordinada fica com o resíduo.
  const residual = tiers[tiers.length - 1];
  let remaining = result;
  for (const tier of tiers) {
    const group = groupOf(tier);
    if (tier === residual) {
      const totalPl = group.reduce((sum, s) => sum + s.netAssets, 0) || 1;
      for (const s of group) alloc.set(s.def.id, remaining * (s.netAssets / totalPl));
      remaining = 0;
    } else {
      const targets = group.map((s) => ({
        s,
        t: s.netAssets * monthlyRate(classTargetAnnual(s.def, a)),
      }));
      const totalTarget = targets.reduce((sum, x) => sum + x.t, 0);
      const pay = remaining > 0 ? Math.min(remaining, totalTarget) : 0;
      for (const { s, t } of targets) {
        alloc.set(s.def.id, totalTarget > 0 ? (t / totalTarget) * pay : 0);
      }
      remaining -= pay;
    }
  }
  return alloc;
}

/** 1.1.0: o índice do fundo é o da subclasse de referência (a única ou a sênior). */
function fundBenchmark(a: ProductAssumptions): { benchmark: Benchmark; annual: number } {
  const ref =
    a.classes.find((c) => c.kind === 'unica') ??
    a.classes.find((c) => c.kind === 'senior') ??
    a.classes[0];
  if (!ref) return { benchmark: 'CDI', annual: a.cdiAnnual };
  return {
    benchmark: ref.benchmark,
    annual: ref.benchmark === 'PRE' ? ref.spread : benchmarkAnnual(ref.benchmark, a),
  };
}

/* --------------------------------------- motor --------------------------------------- */

export function runProjection(
  a: ProductAssumptions,
  methodology: ViabilityMethodology = CURRENT_VIABILITY_METHODOLOGY,
): ProjectionResult {
  const v110 = methodology === '1.1.0';
  const n = a.horizonMonths;
  const isFii = a.fundType === 'FII';
  const states: ClassState[] = a.classes.map((def) => ({
    def,
    quotas: 0,
    quota: 100,
    netAssets: 0,
    trIndex: 100,
    cf: new Array<number>(n).fill(0),
  }));
  const sumWeights = a.assets.reduce((s, x) => s + x.weight, 0) || 1;
  const months: ProjectionMonth[] = [];
  const fundCf = new Array<number>(n).fill(0);
  const benchmark = v110
    ? fundBenchmark(a)
    : { benchmark: 'CDI' as Benchmark, annual: a.cdiAnnual };
  const benchmarkMonthly = monthlyRate(benchmark.annual);

  let fundIndex = 100;
  let benchmarkIndex = 100;
  let totalInflow = 0;
  let totalDistributed = 0;
  let performanceCarry = 0;

  for (let m = 1; m <= n; m++) {
    // 1) Captação: cada subclasse compra cotas na cota corrente.
    let inflow = 0;
    const inflowOf = (s: ClassState) =>
      (m === 1 ? s.def.initialCapital : 0) + (m <= s.def.inflowMonths ? s.def.monthlyInflow : 0);
    for (const s of states) {
      const amount = inflowOf(s);
      if (amount > 0) {
        s.quotas += amount / s.quota;
        s.netAssets = s.quotas * s.quota;
        inflow += amount;
        s.cf[m - 1] -= amount;
      }
    }
    totalInflow += inflow;
    fundCf[m - 1] -= inflow;

    const plBefore = states.reduce((sum, s) => sum + s.netAssets, 0);
    const invested = plBefore * (a.allocationPct / 100);
    const cashBefore = plBefore - invested;

    // 2) Receita e perda por ativo (1.0.0: o FII não tinha perda).
    let assetIncome = 0;
    let lossTotal = 0;
    for (const asset of a.assets) {
      const inv = invested * (asset.weight / sumWeights);
      assetIncome += inv * monthlyRate(assetAnnual(asset, a));
      if (v110 || !isFii) lossTotal += inv * monthlyRate(asset.lossRate);
    }
    const losses = -lossTotal;
    const cashIncome = cashBefore * monthlyRate((a.cdiAnnual * a.cashYieldPctCdi) / 100);
    const appreciation = isFii ? invested * monthlyRate(a.appreciationAnnual) : 0;
    const totalIncome = assetIncome + cashIncome + appreciation;
    const financialMargin = totalIncome + losses;

    // 3) Despesas.
    const adminExpense = plBefore * monthlyRate(a.adminFeeAnnual);
    const managementExpense = plBefore * monthlyRate(a.managementFeeAnnual);
    const custodyExpense = plBefore * monthlyRate(a.custodyFeeAnnual);
    const auditExpense = a.auditCostMonthly;
    const otherExpense = a.otherCostMonthly;
    const structuringExpense = m === 1 ? a.structuringCost : 0;
    const otherExpenses =
      adminExpense +
      managementExpense +
      custodyExpense +
      auditExpense +
      otherExpense +
      structuringExpense;
    let performanceExpense = 0;
    if (a.performanceBenchmark !== 'none' && a.performanceFeePct > 0) {
      const hurdle = plBefore * monthlyRate(benchmarkAnnual(a.performanceBenchmark, a));
      if (v110) {
        // Marca d'água: o excesso negativo acumula e é compensado antes de cobrar de novo.
        const accumulated = performanceCarry + (financialMargin - otherExpenses - hurdle);
        if (accumulated > 0) {
          performanceExpense = accumulated * (a.performanceFeePct / 100);
          performanceCarry = 0;
        } else {
          performanceCarry = accumulated;
        }
      } else {
        const excess = financialMargin - hurdle;
        if (excess > 0) performanceExpense = excess * (a.performanceFeePct / 100);
      }
    }
    const totalExpense = otherExpenses + performanceExpense;
    const netResult = financialMargin - totalExpense;

    // 4) Cascata, cotas e distribuição.
    const alloc = waterfall(netResult, states, a, methodology);
    const classMonths: ClassMonth[] = [];
    let distributions = 0;
    for (const s of states) {
      const result = alloc.get(s.def.id) ?? 0;
      const ret = s.netAssets > 0 ? result / s.netAssets : 0;
      s.quota *= 1 + ret;
      s.trIndex *= 1 + ret;
      s.netAssets = s.quotas * s.quota;
      let distributed = 0;
      if (a.distributeMonthly && result > 0) {
        distributed = result * (a.payoutRatioPct / 100);
        if (s.quotas > 0) s.quota -= distributed / s.quotas;
        s.netAssets = s.quotas * s.quota;
        distributions += distributed;
        s.cf[m - 1] += distributed;
        fundCf[m - 1] += distributed;
      }
      classMonths.push({
        id: s.def.id,
        name: s.def.name,
        kind: s.def.kind,
        netAssets: s.netAssets,
        quota: s.quota,
        quotas: s.quotas,
        result,
        inflow: inflowOf(s),
        distributed,
      });
    }
    totalDistributed += distributions;

    const netAssets = states.reduce((sum, s) => sum + s.netAssets, 0);
    const portfolio = netAssets * (a.allocationPct / 100);
    if (plBefore > 0) fundIndex *= 1 + netResult / plBefore;
    benchmarkIndex *= 1 + benchmarkMonthly;
    const juniorPl = states
      .filter((s) => s.def.kind === 'subordinada' || s.def.kind === 'mezanino')
      .reduce((sum, s) => sum + s.netAssets, 0);

    // No último mês, o cotista "resgata" o PL final (para fechar a TIR).
    if (m === n) {
      for (const s of states) s.cf[m - 1] += s.netAssets;
      fundCf[m - 1] += netAssets;
    }

    months.push({
      month: m,
      date: addMonths(a.startDate, m - 1),
      inflow,
      assetIncome,
      cashIncome,
      appreciation,
      totalIncome,
      losses,
      financialMargin,
      adminExpense,
      managementExpense,
      custodyExpense,
      auditExpense,
      otherExpense,
      structuringExpense,
      performanceExpense,
      totalExpense,
      netResult,
      distributions,
      portfolio,
      cash: netAssets - portfolio,
      netAssets,
      classes: classMonths,
      subordinationPct: netAssets > 0 ? (juniorPl / netAssets) * 100 : 0,
      fundIndex,
      benchmarkIndex,
    });
  }

  const last = months[months.length - 1];
  const cumulativeReturn = fundIndex / 100 - 1;
  const benchmarkCumulative = benchmarkIndex / 100 - 1;
  return {
    months,
    summary: {
      methodology,
      finalNetAssets: last?.netAssets ?? 0,
      totalInflow,
      totalDistributed,
      cumulativeReturn,
      annualReturn: n > 0 ? Math.pow(fundIndex / 100, 12 / n) - 1 : 0,
      benchmark: benchmark.benchmark,
      benchmarkCumulative,
      excessReturn: cumulativeReturn - benchmarkCumulative,
      finalSubordinationPct: last?.subordinationPct ?? 0,
      fundIrrAnnual: annualize(irrMonthly(fundCf)),
      classes: states.map((s) => {
        const annualReturn = n > 0 ? Math.pow(s.trIndex / 100, 12 / n) - 1 : 0;
        const bench = benchmarkAnnual(s.def.benchmark, a) / 100;
        return {
          id: s.def.id,
          name: s.def.name,
          kind: s.def.kind,
          benchmark: s.def.benchmark,
          targetSpread: s.def.spread,
          finalQuota: s.quota,
          cumulativeReturn: s.trIndex / 100 - 1,
          annualReturn,
          benchmarkAnnual: bench,
          realizedSpread: annualReturn - bench,
          irrAnnual: annualize(irrMonthly(s.cf)),
        };
      }),
    },
  };
}

/** A DRE somada do horizonte (a que o pacote do sistema anterior confere). */
export function horizonTotals(result: ProjectionResult) {
  const sum = (pick: (m: ProjectionMonth) => number) =>
    result.months.reduce((total, m) => total + pick(m), 0);
  return {
    assetIncome: sum((m) => m.assetIncome),
    cashIncome: sum((m) => m.cashIncome),
    appreciation: sum((m) => m.appreciation),
    losses: sum((m) => m.losses),
    financialMargin: sum((m) => m.financialMargin),
    adminExpense: sum((m) => m.adminExpense),
    managementExpense: sum((m) => m.managementExpense),
    custodyExpense: sum((m) => m.custodyExpense),
    auditExpense: sum((m) => m.auditExpense),
    otherExpense: sum((m) => m.otherExpense),
    structuringExpense: sum((m) => m.structuringExpense),
    performanceExpense: sum((m) => m.performanceExpense),
    totalExpense: sum((m) => m.totalExpense),
    netResult: sum((m) => m.netResult),
    distributions: sum((m) => m.distributions),
  };
}
