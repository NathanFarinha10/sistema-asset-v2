import { annualizeIrr, monthlyIrr } from './irr';
import { addMonths, monthIndex, monthOf } from './months';

/**
 * O waterfall (cascata de distribuição) de private equity (pacote real-estate-equity, regra 1.6).
 * Função pura, sem dado de entrada no sistema anterior: nenhum dos 29 projetos tem configuração, e
 * a tela nunca existiu. Entra como regra de negócio testada e independente do resto; o dado só
 * chega com o contrato real de cada SPE ou holding.
 *
 * Dois modelos, escolhidos em `model`:
 *
 * - `european`: whole-deal internacional. O equity do veículo (LP e co-investimento do GP) recebe
 *   retorno de capital + preferred, depois o catch-up do GP e o promote por faixas de TIR. As
 *   faixas se resolvem por saldos acumulados (exato, sem root-finding): cada hurdle mantém um saldo
 *   que capitaliza à taxa da faixa e é abatido pelas distribuições; a faixa é atingida quando zera.
 * - `indexed_balance`: padrão de SCP/SPE brasileira. O saldo do investidor é corrigido mês a mês
 *   por um índice (IPCA, INCC, IGP-M) mais juros a.a. Enquanto o saldo corrigido estiver negativo,
 *   tudo que entra abate o saldo; quando cruza zero, o excedente é dividido com o gestor pela taxa
 *   de performance. Gatilhos sucessivos ("Retorno Alvo I, II…") operam em cascata: o fluxo líquido
 *   de um alimenta o seguinte.
 */

export const WATERFALL_METHOD_VERSION = '1.0.0';

export type WaterfallModel = 'european' | 'indexed_balance';

export interface WaterfallTier {
  /** O teto da faixa em % a.a.; nulo é a faixa final, sem teto. */
  upToIrrPct: number | null;
  /** O promote do GP nessa faixa (%). */
  promotePct: number;
}

/** Um gatilho do modelo indexado: saldo corrigido por índice + juros, com performance acima do alvo. */
export interface IndexedTier {
  label: string;
  /** `IPCA`, `INCC`, `IGPM` ou nulo (só juros). */
  indexCode: string | null;
  /** Os juros a.a. sobre o saldo devedor. */
  interestRatePct: number;
  /** A % do excedente acima do alvo que vai ao gestor. */
  performancePct: number;
  /**
   * O índice projetado (% a.a.) para os meses sem dado realizado. O histórico do índice cobre só
   * até o último mês publicado, e a projeção vai além: o futuro precisa de uma premissa explícita.
   */
  projectedIndexPct: number;
}

export interface WaterfallConfig {
  enabled: boolean;
  model: WaterfallModel;
  /** A % do equity aportada pelos LPs (LP + GP = 100). */
  lpCapitalPct: number;
  gpCapitalPct: number;
  // modelo europeu
  preferredReturnPct: number;
  catchUp: boolean;
  /** O catch-up em % (100 é o cheio). */
  catchUpPct: number;
  tiers: WaterfallTier[];
  // modelo indexado
  indexedTiers: IndexedTier[];
}

export function defaultWaterfall(): WaterfallConfig {
  return {
    enabled: false,
    model: 'european',
    lpCapitalPct: 80,
    gpCapitalPct: 20,
    preferredReturnPct: 8,
    catchUp: true,
    catchUpPct: 100,
    tiers: [{ upToIrrPct: null, promotePct: 20 }],
    indexedTiers: [
      {
        label: 'Retorno Alvo I',
        indexCode: 'IPCA',
        interestRatePct: 12,
        performancePct: 20,
        projectedIndexPct: 4.5,
      },
    ],
  };
}

export interface WaterfallParty {
  capital: number;
  distributions: number;
  profit: number;
  irr: number | null;
  moic: number | null;
}

export interface IndexedTierResult {
  label: string;
  indexCode: string | null;
  interestRatePct: number;
  performancePct: number;
  /** O mês em que o saldo corrigido cruzou zero. */
  hurdleReachedMonth: string | null;
  /** A correção monetária acumulada (negativa: aprofunda o saldo devedor). */
  correctionTotal: number;
  /** Os juros acumulados (negativos). */
  interestTotal: number;
  finalBalance: number;
  /** A performance paga ao gestor neste gatilho. */
  performance: number;
  monthsWithActualIndex: number;
  monthsWithProjectedIndex: number;
}

export interface WaterfallResult {
  applicable: boolean;
  model: WaterfallModel;
  totalContributions: number;
  totalDistributions: number;
  /** A TIR bruta do equity do veículo. */
  dealIrr: number | null;
  dealMoic: number | null;
  lp: WaterfallParty;
  /** O GP inclui o co-investimento e o promote. */
  gp: WaterfallParty;
  /** O carried interest total do GP. */
  promoteTotal: number;
  months: number;
  indexedTiers: IndexedTierResult[];
}

/** Os índices de correção: código → (`AAAA-MM` → variação % do mês). */
export type IndexSeries = Record<string, Record<string, number>>;

const TINY = 1e-6;

function party(flows: readonly number[], capital: number): WaterfallParty {
  const distributions = flows.reduce((acc, f) => acc + Math.max(0, f), 0);
  return {
    capital,
    distributions,
    profit: distributions - capital,
    irr: annualizeIrr(monthlyIrr(flows)),
    moic: capital > 0 ? distributions / capital : null,
  };
}

const emptyResult = (model: WaterfallModel): WaterfallResult => ({
  applicable: false,
  model,
  totalContributions: 0,
  totalDistributions: 0,
  dealIrr: null,
  dealMoic: null,
  lp: { capital: 0, distributions: 0, profit: 0, irr: null, moic: null },
  gp: { capital: 0, distributions: 0, profit: 0, irr: null, moic: null },
  promoteTotal: 0,
  months: 0,
  indexedTiers: [],
});

interface EquityFlow {
  /** `AAAA-MM`: negativo é aporte e positivo é distribuição. */
  month: string;
  net: number;
}

/**
 * Roda a cascata sobre o fluxo de equity do veículo (negativo é aporte, positivo é distribuição),
 * no modelo configurado. Cascata desligada não produz número nenhum (cada chamador não precisa se
 * defender passando um fluxo vazio).
 */
export function runWaterfall(
  equityCashFlow: readonly EquityFlow[],
  config: WaterfallConfig,
  indexSeries: IndexSeries = {},
): WaterfallResult {
  if (!config.enabled) return emptyResult(config.model);
  if (config.model === 'indexed_balance')
    return runIndexedWaterfall(equityCashFlow, config, indexSeries);
  return runEuropeanWaterfall(equityCashFlow, config);
}

/** O fluxo sem ruído, por mês, e o vetor denso a partir do primeiro mês. */
function denseEquity(flows: readonly EquityFlow[]) {
  const clean = flows
    .filter((f) => Math.abs(f.net) > TINY)
    .map((f) => ({ month: monthOf(f.month), net: f.net }))
    .sort((a, b) => a.month.localeCompare(b.month));
  if (clean.length === 0) return null;
  const start = clean[0].month;
  const horizon = Math.max(...clean.map((f) => monthIndex(f.month, start)));
  const dense = new Array<number>(horizon + 1).fill(0);
  for (const f of clean) dense[monthIndex(f.month, start)] += f.net;
  return { start, horizon, dense };
}

/**
 * O modelo brasileiro de saldo corrigido. Cada gatilho mantém um saldo do investidor corrigido por
 * índice e juros; enquanto negativo, o fluxo abate o saldo; ao cruzar zero, o excedente é dividido
 * com o gestor. O fluxo líquido de performance alimenta o gatilho seguinte.
 */
export function runIndexedWaterfall(
  equityCashFlow: readonly EquityFlow[],
  config: WaterfallConfig,
  indexSeries: IndexSeries = {},
): WaterfallResult {
  const equity = denseEquity(equityCashFlow);
  if (!equity) return emptyResult('indexed_balance');
  const { start, horizon, dense } = equity;

  const tiers = config.indexedTiers.filter((t) => t.performancePct > 0 || t.interestRatePct > 0);
  const lpWeight = config.lpCapitalPct / 100;
  const gpWeight = config.gpCapitalPct / 100;

  const state = tiers.map((tier) => ({
    tier,
    balance: 0,
    correction: 0,
    interest: 0,
    performance: 0,
    reachedAt: null as string | null,
    monthlyInterest: Math.pow(1 + tier.interestRatePct / 100, 1 / 12) - 1,
    // A premissa para os meses sem índice publicado (a projeção vai além do histórico).
    monthlyProjected: Math.pow(1 + (tier.projectedIndexPct ?? 0) / 100, 1 / 12) - 1,
    monthsActual: 0,
    monthsProjected: 0,
  }));

  const investorFlows = new Array<number>(horizon + 1).fill(0);
  const promoteFlows = new Array<number>(horizon + 1).fill(0);
  let totalContributions = 0;

  for (let i = 0; i <= horizon; i++) {
    const month = addMonths(start, i);
    let flow = dense[i];
    if (flow < -TINY) totalContributions += -flow;

    // Cascata: cada gatilho consome o fluxo remanescente.
    for (const s of state) {
      // O índice realizado quando publicado; a premissa projetada para o futuro.
      let indexRate = 0;
      if (s.tier.indexCode) {
        const actual = indexSeries[s.tier.indexCode]?.[month];
        if (actual != null) {
          indexRate = actual / 100;
          if (s.balance < 0) s.monthsActual++;
        } else {
          indexRate = s.monthlyProjected;
          if (s.balance < 0) s.monthsProjected++;
        }
      }
      // Correção e juros incidem sobre o saldo devedor (negativo é capital ainda não devolvido).
      const correction = s.balance < 0 ? s.balance * indexRate : 0;
      const interest = s.balance < 0 ? s.balance * s.monthlyInterest : 0;
      s.correction += correction;
      s.interest += interest;

      const movement = flow + correction + interest;
      const next = s.balance + movement;

      // O excedente sujeito a performance: só a parte acima de zero do saldo corrigido.
      const excess = Math.max(0, Math.min(movement, next));
      const performance = excess * (s.tier.performancePct / 100);
      s.performance += performance;
      s.balance = next - performance; // a performance sai do saldo do investidor
      if (s.reachedAt === null && next > TINY) s.reachedAt = month;

      promoteFlows[i] += performance;
      flow -= performance; // o gatilho seguinte opera sobre o fluxo já líquido
    }
    investorFlows[i] += flow;
  }

  const lpFlows = investorFlows.map((v) => v * lpWeight);
  const gpFlows = investorFlows.map((v, i) => v * gpWeight + promoteFlows[i]);
  const totalDistributions =
    lpFlows.reduce((acc, f) => acc + Math.max(0, f), 0) +
    gpFlows.reduce((acc, f) => acc + Math.max(0, f), 0);

  return {
    applicable: true,
    model: 'indexed_balance',
    totalContributions,
    totalDistributions,
    dealIrr: annualizeIrr(monthlyIrr(dense)),
    dealMoic: totalContributions > 0 ? totalDistributions / totalContributions : null,
    lp: party(lpFlows, totalContributions * lpWeight),
    gp: party(gpFlows, totalContributions * gpWeight),
    promoteTotal: promoteFlows.reduce((acc, v) => acc + v, 0),
    months: horizon,
    indexedTiers: state.map((s) => ({
      label: s.tier.label,
      indexCode: s.tier.indexCode,
      interestRatePct: s.tier.interestRatePct,
      performancePct: s.tier.performancePct,
      hurdleReachedMonth: s.reachedAt,
      correctionTotal: s.correction,
      interestTotal: s.interest,
      finalBalance: s.balance,
      performance: s.performance,
      monthsWithActualIndex: s.monthsActual,
      monthsWithProjectedIndex: s.monthsProjected,
    })),
  };
}

/** O modelo europeu: retorno de capital, preferred, catch-up e promote por faixas de TIR. */
export function runEuropeanWaterfall(
  equityCashFlow: readonly EquityFlow[],
  config: WaterfallConfig,
): WaterfallResult {
  const equity = denseEquity(equityCashFlow);
  if (!equity) return emptyResult('european');
  const { horizon, dense } = equity;

  const lpWeight = config.lpCapitalPct / 100;
  const gpWeight = config.gpCapitalPct / 100;

  // Os hurdles finitos em ordem: [preferred, faixas finitas…]; o promote da faixa i vale acima do
  // hurdle i.
  const finiteTiers = config.tiers.filter((t) => t.upToIrrPct !== null);
  const hurdleRates = [
    config.preferredReturnPct,
    ...finiteTiers.map((t) => t.upToIrrPct as number),
  ];
  const monthlyRate = hurdleRates.map((h) => Math.pow(1 + h / 100, 1 / 12) - 1);
  const balances = hurdleRates.map(() => 0); // capitaliza a cada mês; as distribuições abatem
  const promoteForBand = (bandsMet: number): number => {
    // bandsMet é quantos hurdles finitos (incluindo o preferred) já foram atingidos.
    if (bandsMet === 0) return 0; // abaixo do preferred
    const tier = config.tiers[bandsMet - 1] ?? config.tiers[config.tiers.length - 1];
    return (tier?.promotePct ?? 0) / 100;
  };

  const lpFlows = new Array<number>(horizon + 1).fill(0);
  const gpFlows = new Array<number>(horizon + 1).fill(0);
  let totalContributions = 0;
  let investorDistributed = 0;
  let promoteTotal = 0;
  let catchUpArmed = false;
  let catchUpDone = false;
  let catchUpTarget = 0;

  const metCount = () => balances.filter((b) => b <= TINY).length;

  for (let m = 0; m <= horizon; m++) {
    for (let k = 0; k < balances.length; k++) balances[k] *= 1 + monthlyRate[k];

    const x = dense[m];
    if (x < -TINY) {
      const amount = -x;
      for (let k = 0; k < balances.length; k++) balances[k] += amount;
      lpFlows[m] -= amount * lpWeight;
      gpFlows[m] -= amount * gpWeight;
      totalContributions += amount;
      continue;
    }
    if (x <= TINY) continue;

    let remaining = x;
    let guard = 0;
    while (remaining > TINY && guard++ < 100) {
      const met = metCount();

      // Catch-up: dispara assim que o preferred é atingido.
      if (met >= 1 && config.catchUp && !catchUpDone) {
        if (!catchUpArmed) {
          const preferredProfit = Math.max(0, investorDistributed - totalContributions);
          const firstPromote = promoteForBand(1); // o promote da 1ª faixa acima do preferred
          catchUpTarget =
            firstPromote < 1 ? (firstPromote / (1 - firstPromote)) * preferredProfit : 0;
          catchUpArmed = true;
        }
        const need = catchUpTarget - promoteTotal;
        if (need > TINY && config.catchUpPct > 0) {
          const catchUpRate = config.catchUpPct / 100;
          const fill = Math.min(remaining, need / catchUpRate);
          const gpCarry = catchUpRate * fill;
          const investors = (1 - catchUpRate) * fill;
          for (let k = 0; k < balances.length; k++) balances[k] -= investors;
          lpFlows[m] += lpWeight * investors;
          gpFlows[m] += gpWeight * investors + gpCarry;
          investorDistributed += investors;
          promoteTotal += gpCarry;
          remaining -= fill;
          continue;
        }
        catchUpDone = true;
      }

      const promote = promoteForBand(met);
      // O teto da faixa atual é o saldo do próximo hurdle não atingido (se houver): para atingi-lo,
      // os investidores precisam receber `nextBalance`.
      const nextBalance = met < balances.length ? balances[met] : Infinity;
      const tierTotal =
        nextBalance === Infinity ? Infinity : promote < 1 ? nextBalance / (1 - promote) : Infinity;
      const fill = Math.min(remaining, tierTotal);
      const investors = (1 - promote) * fill;
      const gpCarry = promote * fill;
      for (let k = 0; k < balances.length; k++) balances[k] -= investors;
      lpFlows[m] += lpWeight * investors;
      gpFlows[m] += gpWeight * investors + gpCarry;
      investorDistributed += investors;
      promoteTotal += gpCarry;
      remaining -= fill;
    }
  }

  const totalDistributions =
    lpFlows.reduce((acc, f) => acc + Math.max(0, f), 0) +
    gpFlows.reduce((acc, f) => acc + Math.max(0, f), 0);
  return {
    applicable: true,
    model: 'european',
    totalContributions,
    totalDistributions,
    dealIrr: annualizeIrr(monthlyIrr(dense)),
    dealMoic: totalContributions > 0 ? totalDistributions / totalContributions : null,
    lp: party(lpFlows, totalContributions * lpWeight),
    gp: party(gpFlows, totalContributions * gpWeight),
    promoteTotal,
    months: horizon,
    indexedTiers: [],
  };
}
