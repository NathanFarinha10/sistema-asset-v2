import type { CreditConfiguration, PddBand } from './creditMethodology';
import { ltvOf } from './creditRating';
import type { CreditExposure, ProvisionResult } from './creditTypes';

/**
 * Motor de provisão (PDD) das CCIs: cálculo puro (pacote gestao-de-ccis, seção 1.3). Duas coisas
 * não são óbvias e mudam muito o número:
 *
 * 1. **Arrasto.** O pior atraso de um devedor contamina as outras CCIs dele. Na carteira real, dez
 *    CCIs do mesmo devedor num veículo, com atrasos de 0 e 21 dias, provisionam todas pela faixa
 *    de 21.
 * 2. **Régua por veículo.** Um veículo pode zerar a provisão (`noProvision`) ou trocar percentuais.
 *    Zerar não é isenção de risco: é dizer que a provisão daquele veículo é apurada fora deste
 *    modelo.
 *
 * A provisão NÃO olha a garantia: 245 dias provisionam igual com LTV de 20% e de 130% (decisão de
 * 24/11/2026: entra como a versão 1.0, e o comitê recalibra em versão nova).
 *
 * Versão do motor: `1.0.0`.
 */

export const CREDIT_PROVISION_ENGINE_VERSION = '1.0.0';

const amount = (value: number | null): number => value ?? 0;

/** A chave de comparação de nomes: sem acento, sem caixa, sem espaço duplo. */
export function normalizeName(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A chave do grupo de arrasto. Sem nome de devedor a CCI não arrasta nem é arrastada: a chave vira
 * única, porque agrupar todos os "sem nome" faria uma provisionar pela pior de outra que não tem
 * relação nenhuma com ela.
 */
export function contagionKey(
  exposure: Pick<CreditExposure, 'id' | 'debtor' | 'vehicle'>,
  byVehicle: boolean,
): string {
  const debtor = normalizeName(exposure.debtor);
  // `normalizeName` deixa o nome em caixa alta sem espaço duplo, então nenhum devedor real produz
  // uma chave em minúsculas com dois-pontos: não colide.
  if (!debtor) return `sem-devedor:${exposure.id}`;
  return byVehicle ? `${debtor}@${normalizeName(exposure.vehicle)}` : debtor;
}

/** A régua efetiva do veículo: a padrão, com as sobrescritas dele aplicadas. */
export function scaleOfVehicle(vehicle: string | null, config: CreditConfiguration): PddBand[] {
  const own = config.vehicleScales[vehicle ?? ''];
  if (!own) return config.pddScale;
  if (own.noProvision) return config.pddScale.map((band) => ({ ...band, pct: 0 }));
  const pcts = own.pcts;
  if (!pcts) return config.pddScale;
  return config.pddScale.map((band) =>
    pcts[band.id] != null ? { ...band, pct: pcts[band.id] } : band,
  );
}

/** A faixa em que um atraso cai. `min`/`max` nulos são "sem piso" e "sem teto". */
export function bandOfDays(days: number, scale: PddBand[]): PddBand {
  for (const band of scale) {
    const aboveFloor = band.min === null || days >= band.min;
    const belowCeiling = band.max === null || days <= band.max;
    if (aboveFloor && belowCeiling) return band;
  }
  return scale[scale.length - 1];
}

/** O pior atraso do grupo de arrasto a que a CCI pertence. */
export function worstDaysOfGroup(
  exposure: CreditExposure,
  portfolio: readonly CreditExposure[],
  config: CreditConfiguration,
): number {
  const key = contagionKey(exposure, config.contagionByVehicle);
  let worst = amount(exposure.daysPastDue);
  for (const other of portfolio) {
    if (other.id === exposure.id) continue;
    if (contagionKey(other, config.contagionByVehicle) !== key) continue;
    worst = Math.max(worst, amount(other.daysPastDue));
  }
  return worst;
}

/** A provisão de uma CCI, já com o arrasto e a régua do veículo. */
export function provisionOf(
  exposure: CreditExposure,
  portfolio: readonly CreditExposure[],
  config: CreditConfiguration,
): ProvisionResult {
  const scale = scaleOfVehicle(exposure.vehicle, config);
  const balance = amount(exposure.balance);
  const ownDays = amount(exposure.daysPastDue);
  const days = worstDaysOfGroup(exposure, portfolio, config);

  const band = bandOfDays(days, scale);
  const ownBand = bandOfDays(ownDays, scale);
  const value = (balance * band.pct) / 100;
  const ownValue = (balance * ownBand.pct) / 100;

  return {
    band,
    pct: band.pct,
    days,
    ownDays,
    amount: value,
    net: balance - value,
    dragged: band.pct > ownBand.pct,
    dragEffect: value - ownValue,
  };
}

export interface BandAggregate {
  band: PddBand;
  count: number;
  balance: number;
  provision: number;
  /** O percentual EFETIVO da faixa: provisão sobre saldo, que difere do nominal onde há régua de veículo. */
  effectivePct: number;
}

export interface PortfolioProvision {
  balance: number;
  provision: number;
  /** A provisão que haveria sem o arrasto: a diferença é o que ele custa. */
  provisionWithoutDrag: number;
  dragEffect: number;
  pct: number;
  net: number;
  /** Quantas CCIs foram arrastadas por outra do mesmo devedor. */
  dragged: number;
  byBand: BandAggregate[];
}

/**
 * A agregação da régua sobre um conjunto de CCIs. O percentual por faixa é o EFETIVO (provisão
 * sobre saldo): o sistema anterior guardava a faixa da PRIMEIRA CCI do grupo e mostrava 0% na faixa
 * de mais de 360 dias porque a primeira era a de HIGH REALTY, sem PDD, embora a faixa provisione
 * 97,4% do saldo.
 */
export function portfolioProvision(
  list: readonly CreditExposure[],
  portfolio: readonly CreditExposure[],
  config: CreditConfiguration,
): PortfolioProvision {
  let balance = 0;
  let provision = 0;
  let withoutDrag = 0;
  let dragged = 0;
  const bands = new Map<
    string,
    { band: PddBand; count: number; balance: number; provision: number }
  >();

  for (const exposure of list) {
    const result = provisionOf(exposure, portfolio, config);
    const own = amount(exposure.balance);
    balance += own;
    provision += result.amount;
    withoutDrag += result.amount - result.dragEffect;
    if (result.dragged) dragged += 1;

    const bucket = bands.get(result.band.id) ?? {
      band: config.pddScale.find((b) => b.id === result.band.id) ?? result.band,
      count: 0,
      balance: 0,
      provision: 0,
    };
    bucket.count += 1;
    bucket.balance += own;
    bucket.provision += result.amount;
    bands.set(result.band.id, bucket);
  }

  return {
    balance,
    provision,
    provisionWithoutDrag: withoutDrag,
    dragEffect: provision - withoutDrag,
    pct: balance > 0 ? (provision / balance) * 100 : 0,
    net: balance - provision,
    dragged,
    byBand: config.pddScale.flatMap((band) => {
      const bucket = bands.get(band.id);
      return bucket
        ? [
            {
              ...bucket,
              effectivePct: bucket.balance > 0 ? (bucket.provision / bucket.balance) * 100 : 0,
            },
          ]
        : [];
    }),
  };
}

/**
 * A elegibilidade do ativo para o fundo, pelos cortes da metodologia. A decisão do analista
 * prevalece sobre a regra, mas fica explícita como decisão, não como se o ativo tivesse passado no
 * critério. Sem garantia informada o LTV não reprova: ausência de laudo não é subcolateralização.
 */
export function isEligible(exposure: CreditExposure, config: CreditConfiguration): boolean {
  if (exposure.manualEligible !== null) return exposure.manualEligible;
  const { maxDaysPastDue, maxLtv } = config.methodology.eligibility;
  if (amount(exposure.daysPastDue) > maxDaysPastDue) return false;
  const ltv = ltvOf(exposure);
  if (ltv !== null && ltv > maxLtv) return false;
  return true;
}
