import type { Premissas } from '../schemas/productSchemas';

import type {
  AssetYieldType,
  ProductAssumptions,
  ProjectionMonth,
  ProjectionResult,
  ProjectionSummary,
} from './viabilityEngine';

/**
 * As premissas do contrato (português) e as do motor (inglês), nos dois sentidos, e a leitura
 * das premissas gravadas no sistema anterior. Puro.
 */

const YIELD_TO_ENGINE: Record<Premissas['ativos'][number]['rendimento'], AssetYieldType> = {
  cdi_mais: 'cdi_plus',
  ipca_mais: 'ipca_plus',
  pre: 'fixed',
};
const YIELD_TO_CONTRACT: Record<AssetYieldType, Premissas['ativos'][number]['rendimento']> = {
  cdi_plus: 'cdi_mais',
  ipca_plus: 'ipca_mais',
  fixed: 'pre',
};

export function toAssumptions(p: Premissas): ProductAssumptions {
  return {
    fundType: p.tipo,
    horizonMonths: p.horizonte_meses,
    startDate: p.data_inicio,
    classes: p.classes.map((c) => ({
      id: c.id,
      name: c.nome,
      kind: c.tipo,
      benchmark: c.indice,
      spread: c.spread,
      initialCapital: c.capital_inicial,
      monthlyInflow: c.captacao_mensal,
      inflowMonths: c.meses_de_captacao,
    })),
    cdiAnnual: p.cdi_aa,
    ipcaAnnual: p.ipca_aa,
    assets: p.ativos.map((a) => ({
      id: a.id,
      name: a.nome,
      weight: a.peso,
      yieldType: YIELD_TO_ENGINE[a.rendimento],
      spread: a.spread,
      lossRate: a.perda_aa,
    })),
    allocationPct: p.alocacao_pct,
    cashYieldPctCdi: p.caixa_pct_cdi,
    appreciationAnnual: p.valorizacao_aa,
    adminFeeAnnual: p.taxa_administracao_aa,
    managementFeeAnnual: p.taxa_gestao_aa,
    custodyFeeAnnual: p.taxa_custodia_aa,
    performanceFeePct: p.taxa_performance_pct,
    performanceBenchmark: p.indice_performance === 'nenhum' ? 'none' : p.indice_performance,
    auditCostMonthly: p.custo_auditoria_mes,
    otherCostMonthly: p.custo_outros_mes,
    structuringCost: p.custo_estruturacao,
    distributeMonthly: p.distribui_mensalmente,
    payoutRatioPct: p.percentual_distribuido,
  };
}

export function toPremissas(a: ProductAssumptions): Premissas {
  return {
    tipo: a.fundType,
    horizonte_meses: a.horizonMonths,
    data_inicio: a.startDate,
    classes: a.classes.map((c) => ({
      id: c.id,
      nome: c.name,
      tipo: c.kind,
      indice: c.benchmark,
      spread: c.spread,
      capital_inicial: c.initialCapital,
      captacao_mensal: c.monthlyInflow,
      meses_de_captacao: c.inflowMonths,
    })),
    cdi_aa: a.cdiAnnual,
    ipca_aa: a.ipcaAnnual,
    ativos: a.assets.map((x) => ({
      id: x.id,
      nome: x.name,
      peso: x.weight,
      rendimento: YIELD_TO_CONTRACT[x.yieldType],
      spread: x.spread,
      perda_aa: x.lossRate,
    })),
    alocacao_pct: a.allocationPct,
    caixa_pct_cdi: a.cashYieldPctCdi,
    valorizacao_aa: a.appreciationAnnual,
    taxa_administracao_aa: a.adminFeeAnnual,
    taxa_gestao_aa: a.managementFeeAnnual,
    taxa_custodia_aa: a.custodyFeeAnnual,
    taxa_performance_pct: a.performanceFeePct,
    indice_performance: a.performanceBenchmark === 'none' ? 'nenhum' : a.performanceBenchmark,
    custo_auditoria_mes: a.auditCostMonthly,
    custo_outros_mes: a.otherCostMonthly,
    custo_estruturacao: a.structuringCost,
    distribui_mensalmente: a.distributeMonthly,
    percentual_distribuido: a.payoutRatioPct,
  };
}

/**
 * As premissas como o sistema anterior as gravou (`product_simulations.assumptions`). O que
 * faltar ganha o padrão do motor (`normalizeAssumptions`, regra 12 do pacote); o custo fixo
 * legado (`fixed_costs_monthly`) soma aos outros custos, como o motor antigo fazia.
 */
export function fromLegacy(
  raw: Record<string, unknown>,
  defaults: ProductAssumptions,
): ProductAssumptions {
  const n = (key: string, fallback: number) =>
    typeof raw[key] === 'number' ? (raw[key] as number) : fallback;
  const classes = Array.isArray(raw.classes) && raw.classes.length > 0 ? raw.classes : null;
  const assets = Array.isArray(raw.assets) && raw.assets.length > 0 ? raw.assets : null;
  const perf = raw.performance_benchmark;
  return {
    fundType: raw.fund_type === 'FII' ? 'FII' : 'FIDC',
    horizonMonths: n('horizon_months', defaults.horizonMonths),
    startDate: typeof raw.start_date === 'string' ? raw.start_date : defaults.startDate,
    classes: classes
      ? classes.map((c: Record<string, unknown>) => ({
          id: String(c.id),
          name: String(c.name),
          kind: c.kind as ProductAssumptions['classes'][number]['kind'],
          benchmark: c.benchmark as ProductAssumptions['classes'][number]['benchmark'],
          spread: Number(c.spread ?? 0),
          initialCapital: Number(c.initial_capital ?? 0),
          monthlyInflow: Number(c.monthly_inflow ?? 0),
          inflowMonths: Number(c.inflow_months ?? 0),
        }))
      : defaults.classes,
    cdiAnnual: n('cdi_annual', defaults.cdiAnnual),
    ipcaAnnual: n('ipca_annual', defaults.ipcaAnnual),
    assets: assets
      ? assets.map((x: Record<string, unknown>) => ({
          id: String(x.id),
          name: String(x.name),
          weight: Number(x.weight ?? 0),
          yieldType: x.yield_type as AssetYieldType,
          spread: Number(x.spread ?? 0),
          lossRate: Number(x.loss_rate ?? 0),
        }))
      : defaults.assets,
    allocationPct: n('asset_allocation_pct', defaults.allocationPct),
    cashYieldPctCdi: n('cash_yield_pct_cdi', defaults.cashYieldPctCdi),
    appreciationAnnual: n('appreciation_annual', defaults.appreciationAnnual),
    adminFeeAnnual: n('admin_fee_annual', defaults.adminFeeAnnual),
    managementFeeAnnual: n('gestao_fee_annual', defaults.managementFeeAnnual),
    custodyFeeAnnual: n('custodia_fee_annual', defaults.custodyFeeAnnual),
    performanceFeePct: n('performance_fee_pct', defaults.performanceFeePct),
    performanceBenchmark:
      perf === 'CDI' || perf === 'IPCA' || perf === 'PRE'
        ? perf
        : perf === 'none'
          ? 'none'
          : defaults.performanceBenchmark,
    auditCostMonthly: n('cost_auditoria_monthly', defaults.auditCostMonthly),
    otherCostMonthly:
      n('cost_outras_monthly', defaults.otherCostMonthly) + n('fixed_costs_monthly', 0),
    structuringCost: n('cost_estruturacao', defaults.structuringCost),
    distributeMonthly:
      typeof raw.distribute_monthly === 'boolean'
        ? raw.distribute_monthly
        : defaults.distributeMonthly,
    payoutRatioPct: n('payout_ratio_pct', defaults.payoutRatioPct),
  };
}

/* --------------------------------- resultado no contrato --------------------------------- */

const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

export function summaryToContract(s: ProjectionSummary) {
  return {
    metodologia: s.methodology,
    pl_final: round(s.finalNetAssets),
    total_captado: round(s.totalInflow),
    total_distribuido: round(s.totalDistributed),
    retorno_acumulado: s.cumulativeReturn,
    retorno_aa: s.annualReturn,
    indice: s.benchmark,
    indice_acumulado: s.benchmarkCumulative,
    retorno_sobre_indice: s.excessReturn,
    subordinacao_final_pct: s.finalSubordinationPct,
    tir_fundo_aa: s.fundIrrAnnual,
    classes: s.classes.map((c) => ({
      id: c.id,
      nome: c.name,
      tipo: c.kind,
      indice: c.benchmark,
      spread_meta: c.targetSpread,
      cota_final: c.finalQuota,
      retorno_acumulado: c.cumulativeReturn,
      retorno_aa: c.annualReturn,
      indice_aa: c.benchmarkAnnual,
      spread_realizado: c.realizedSpread,
      tir_aa: c.irrAnnual,
    })),
  };
}

const monthToContract = (m: ProjectionMonth) => ({
  mes: m.month,
  data: m.date,
  captacao: round(m.inflow),
  receita_ativos: round(m.assetIncome),
  receita_caixa: round(m.cashIncome),
  valorizacao: round(m.appreciation),
  perdas: round(m.losses),
  margem_financeira: round(m.financialMargin),
  despesas: round(m.totalExpense),
  despesa_performance: round(m.performanceExpense),
  resultado: round(m.netResult),
  distribuicoes: round(m.distributions),
  carteira: round(m.portfolio),
  caixa: round(m.cash),
  pl: round(m.netAssets),
  subordinacao_pct: m.subordinationPct,
  indice_fundo: m.fundIndex,
  indice_comparacao: m.benchmarkIndex,
  classes: m.classes.map((c) => ({
    id: c.id,
    pl: round(c.netAssets),
    cota: c.quota,
    resultado: round(c.result),
  })),
});

export function projectionToContract(result: ProjectionResult, totals: Record<string, number>) {
  return {
    resumo: summaryToContract(result.summary),
    dre_do_horizonte: {
      receita_ativos: round(totals.assetIncome),
      receita_caixa: round(totals.cashIncome),
      valorizacao: round(totals.appreciation),
      perdas: round(totals.losses),
      margem_financeira: round(totals.financialMargin),
      despesa_administracao: round(totals.adminExpense),
      despesa_gestao: round(totals.managementExpense),
      despesa_custodia: round(totals.custodyExpense),
      despesa_auditoria: round(totals.auditExpense),
      despesa_outras: round(totals.otherExpense),
      despesa_estruturacao: round(totals.structuringExpense),
      despesa_performance: round(totals.performanceExpense),
      despesas: round(totals.totalExpense),
      resultado: round(totals.netResult),
      distribuicoes: round(totals.distributions),
    },
    meses: result.months.map(monthToContract),
  };
}
