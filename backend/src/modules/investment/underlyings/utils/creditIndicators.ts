import type { CreditConfiguration, PddBand } from './creditMethodology';
import {
  bandOfDays,
  contagionKey,
  isEligible,
  provisionOf,
  scaleOfVehicle,
} from './creditProvision';
import type { CreditExposure } from './creditTypes';

/**
 * Indicadores e simulação da carteira de CCIs: cálculo puro (pacote gestao-de-ccis, seção 1.4).
 * Três decisões que não são óbvias estão comentadas onde acontecem: o que conta como inadimplente,
 * por que a garantia soma o colateral retido e por que a simulação opera por faixa da régua e não
 * por dia solto. As séries de acompanhamento NÃO vêm: eram constantes digitadas no código, e passam
 * a ser fatos mensais da servicer (ingestão, etapa seguinte).
 *
 * Versão do motor: `1.0.0`.
 */

export const CREDIT_INDICATORS_ENGINE_VERSION = '1.0.0';

export const NOT_INFORMED = 'Não informado';

const amount = (value: number | null | undefined): number => value ?? 0;
const has = (value: number | null | undefined): value is number =>
  value !== null && value !== undefined && Number.isFinite(value);

/**
 * A garantia total: o laudo mais o colateral retido. O retido (recebíveis segurados até o LTV
 * voltar ao alvo) é garantia de fato, e ignorá-lo faria o LTV da carteira parecer pior do que é.
 */
export const totalCollateralOf = (
  exposure: Pick<CreditExposure, 'collateralValue' | 'retainedCollateral'>,
): number => amount(exposure.collateralValue) + amount(exposure.retainedCollateral);

export interface CreditKpis {
  count: number;
  balance: number;
  collateral: number;
  /** O LTV da carteira: saldo de TODAS as CCIs sobre a garantia total, em %. */
  ltv: number | null;
  /**
   * O mesmo LTV só sobre as CCIs que têm garantia. O da carteira inclui no numerador o saldo das
   * que não têm (R$ 204 mil na base de 28: 55,25% contra 54,74%); os dois são exibidos para quem
   * lê saber o que o número mede.
   */
  ltvCovered: number | null;
  provision: number;
  provisionPct: number;
  netBalance: number;
  /** % do saldo em contratos com QUALQUER atraso: o contrato inteiro. */
  pctPastDue: number | null;
  /** % do saldo em contratos com mais de 90 dias. */
  pctOver90: number | null;
  /** Contratos e valor efetivamente vencidos e não pagos. */
  overdueCount: number;
  overdueAmount: number;
  /** Só a parcela vencida e não paga que a servicer reporta, sobre o saldo. */
  pctOverdue: number | null;
  /** Médias ponderadas pelo saldo, só de quem tem o dado. */
  durationAvg: number | null;
  rateAvg: number | null;
  eligibleCount: number;
  eligibleAmount: number;
  ineligibleAmount: number;
}

/**
 * Os indicadores da carteira. `pctPastDue` e `pctOverdue` medem coisas diferentes e as duas
 * importam: a primeira é o saldo dos contratos que têm algum atraso (o contrato inteiro); a
 * segunda é só a parcela vencida e não paga. Um contrato de R$ 1 mi com R$ 5 mil vencidos entra
 * inteiro na primeira e só com os R$ 5 mil na segunda.
 */
export function creditKpis(
  list: readonly CreditExposure[],
  portfolio: readonly CreditExposure[],
  config: CreditConfiguration,
): CreditKpis {
  let balance = 0;
  let pastDueBalance = 0;
  let over90Balance = 0;
  let collateral = 0;
  let coveredBalance = 0;
  let coveredCollateral = 0;
  let durationNum = 0;
  let durationDen = 0;
  let rateNum = 0;
  let rateDen = 0;
  let overdueCount = 0;
  let overdueAmount = 0;
  let eligibleCount = 0;
  let eligibleAmount = 0;
  let provision = 0;

  for (const exposure of list) {
    const own = amount(exposure.balance);
    balance += own;

    const days = amount(exposure.daysPastDue);
    if (days > 0) pastDueBalance += own;
    if (days > 90) over90Balance += own;

    // Inadimplente é o valor vencido e não pago que a servicer reporta, não o saldo do contrato.
    const overdue = amount(exposure.overdueAmount);
    if (overdue > 0) {
      overdueCount += 1;
      overdueAmount += overdue;
    }

    const total = totalCollateralOf(exposure);
    collateral += total;
    if (total > 0) {
      coveredBalance += own;
      coveredCollateral += total;
    }

    if (has(exposure.duration)) {
      durationNum += exposure.duration * own;
      durationDen += own;
    }
    if (has(exposure.rate)) {
      rateNum += exposure.rate * own;
      rateDen += own;
    }

    if (isEligible(exposure, config)) {
      eligibleCount += 1;
      eligibleAmount += own;
    }
    provision += provisionOf(exposure, portfolio, config).amount;
  }

  return {
    count: list.length,
    balance,
    collateral,
    ltv: collateral > 0 ? (balance / collateral) * 100 : null,
    ltvCovered: coveredCollateral > 0 ? (coveredBalance / coveredCollateral) * 100 : null,
    provision,
    provisionPct: balance > 0 ? (provision / balance) * 100 : 0,
    netBalance: balance - provision,
    pctPastDue: balance > 0 ? (pastDueBalance / balance) * 100 : null,
    pctOver90: balance > 0 ? (over90Balance / balance) * 100 : null,
    overdueCount,
    overdueAmount,
    pctOverdue: balance > 0 ? (overdueAmount / balance) * 100 : null,
    durationAvg: durationDen > 0 ? durationNum / durationDen : null,
    rateAvg: rateDen > 0 ? rateNum / rateDen : null,
    eligibleCount,
    eligibleAmount,
    ineligibleAmount: balance - eligibleAmount,
  };
}

export interface CategorySlice {
  label: string;
  amount: number;
  pct: number;
}

/**
 * O saldo agrupado por uma categoria qualquer. "Não informado" vai sempre para o fim: costuma ser
 * grande e, ordenado junto, encabeçaria a legenda como se fosse a principal categoria.
 */
export function byCategory(
  list: readonly CreditExposure[],
  key: (exposure: CreditExposure) => string | null,
): CategorySlice[] {
  const totals = new Map<string, number>();
  for (const exposure of list) {
    const raw = key(exposure);
    const label = raw === null || raw === '' || raw === '—' ? NOT_INFORMED : raw;
    totals.set(label, (totals.get(label) ?? 0) + amount(exposure.balance));
  }
  const total = [...totals.values()].reduce((sum, value) => sum + value, 0);
  return [...totals.entries()]
    .sort((a, b) => {
      if (a[0] === NOT_INFORMED) return 1;
      if (b[0] === NOT_INFORMED) return -1;
      return b[1] - a[1];
    })
    .map(([label, value]) => ({
      label,
      amount: value,
      pct: total > 0 ? (value / total) * 100 : 0,
    }));
}

export interface DebtorGroup {
  key: string;
  debtor: string;
  vehicle: string;
  /** Quantas CCIs o devedor tem neste grupo. */
  count: number;
  balance: number;
  /** O pior atraso do grupo: é ele que define a faixa de todas. */
  days: number;
}

/**
 * Os devedores agrupados como a provisão os enxerga. A faixa é definida pelo pior atraso do devedor
 * e vale para todas as CCIs dele, então simular sobre o saldo consolidado do grupo é o cálculo
 * correto: simular CCI a CCI daria um número que a régua nunca produziria.
 */
export function debtorGroups(
  list: readonly CreditExposure[],
  config: CreditConfiguration,
): DebtorGroup[] {
  const groups = new Map<string, DebtorGroup>();
  for (const exposure of list) {
    const key = contagionKey(exposure, config.contagionByVehicle);
    const group = groups.get(key) ?? {
      key,
      debtor: exposure.debtor ?? NOT_INFORMED,
      vehicle: exposure.vehicle ?? '',
      count: 0,
      balance: 0,
      days: 0,
    };
    group.count += 1;
    group.balance += amount(exposure.balance);
    group.days = Math.max(group.days, amount(exposure.daysPastDue));
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.balance - a.balance);
}

export interface Scenario {
  band: PddBand;
  pct: number;
  balance: number;
  provision: number;
  /** O saldo já provisionado: o valor pelo qual a carteira fica marcada. */
  priced: number;
}

export const scenarioOfBand = (balance: number, band: PddBand): Scenario => ({
  band,
  pct: band.pct,
  balance,
  provision: (balance * band.pct) / 100,
  priced: balance - (balance * band.pct) / 100,
});

export interface SimulationLine {
  group: DebtorGroup;
  current: Scenario;
  /** Nulo quando o devedor ficou em "manter". */
  simulated: Scenario | null;
  /** Quanto a provisão do grupo muda no cenário. */
  delta: number;
}

export interface Simulation {
  lines: SimulationLine[];
  currentProvision: number;
  simulatedProvision: number;
  delta: number;
  /** Quantos devedores estão com cenário aplicado. */
  simulatedCount: number;
  balance: number;
}

/**
 * Simula a provisão movendo devedores de faixa. Opera por FAIXA da régua, não por dia solto: a
 * provisão é uma função em degraus, e escolher "91 a 120 dias" garante que o que está selecionado
 * é exatamente o que está sendo calculado. `scenarios` mapeia a chave do grupo ao id da faixa; faixa
 * que não existe é ignorada. Não grava nada: o estado é de quem chama.
 */
export function simulateProvision(
  list: readonly CreditExposure[],
  config: CreditConfiguration,
  scenarios: Readonly<Record<string, string>>,
): Simulation {
  const groups = debtorGroups(list, config);
  let current = 0;
  let simulated = 0;
  let simulatedCount = 0;
  let balance = 0;

  const lines = groups.map((group) => {
    const scale = scaleOfVehicle(group.vehicle, config);
    const now = scenarioOfBand(group.balance, bandOfDays(group.days, scale));
    const bandId = scenarios[group.key];
    const band = bandId ? (scale.find((b) => b.id === bandId) ?? null) : null;
    const next = band ? scenarioOfBand(group.balance, band) : null;

    const effective = next ?? now;
    current += now.provision;
    simulated += effective.provision;
    balance += group.balance;
    if (next) simulatedCount += 1;

    return { group, current: now, simulated: next, delta: effective.provision - now.provision };
  });

  return {
    lines,
    currentProvision: current,
    simulatedProvision: simulated,
    delta: simulated - current,
    simulatedCount,
    balance,
  };
}

/** Filtra a carteira pelo veículo em foco. Nulo é a carteira toda. */
export const inScope = (list: readonly CreditExposure[], vehicle: string | null) =>
  vehicle === null ? [...list] : list.filter((exposure) => exposure.vehicle === vehicle);

/**
 * A data-base do escopo, quando ela vale para todos os ativos dele. Com fechamentos de meses
 * diferentes a data volta nula: exibir um mês só, quando os ativos foram apurados em meses
 * distintos, diria que a carteira inteira está naquela data.
 */
export function dataBaseOf(list: readonly CreditExposure[]): {
  date: string | null;
  divergent: boolean;
} {
  const dates = [...new Set(list.map((e) => e.dataBase).filter((d): d is string => !!d))];
  if (dates.length === 0) return { date: null, divergent: false };
  const months = new Set(dates.map((d) => d.slice(0, 7)));
  return months.size === 1
    ? { date: [...dates].sort().reverse()[0], divergent: false }
    : { date: null, divergent: true };
}

/** A concentração: quanto os `topN` maiores devedores representam do saldo. */
export function concentration(
  list: readonly CreditExposure[],
  config: CreditConfiguration,
  topN = 5,
): number | null {
  const groups = debtorGroups(list, config);
  const total = groups.reduce((sum, g) => sum + g.balance, 0);
  if (total <= 0) return null;
  return (groups.slice(0, topN).reduce((sum, g) => sum + g.balance, 0) / total) * 100;
}
