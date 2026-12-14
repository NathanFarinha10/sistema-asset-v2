import type { LiquidityProfile } from './liquidity';
import { redemptionHorizon, type DayCount } from './terms';

/**
 * O perfil de liquidez de um instrumento: o giro diário (cota e ação negociadas em bolsa) e o
 * prazo de resgate (cota de fundo aberto). A fonte é o cadastro: a ficha do instrumento e, na cota
 * de fundo que está no cadastro, o próprio fundo (pelo CNPJ). Um fundo investido se cadastra uma
 * vez e serve a todos os fundos que o detêm. O perfil informado à mão na Liquidez é ajuste: vale
 * campo a campo, e o campo vazio nunca apaga o que o cadastro traz (regra de dado 3). Puro.
 */

export type ProfileOrigin = 'manual' | 'cadastro';

export interface ResolvedProfile extends LiquidityProfile {
  dailyVolumeOrigin: ProfileOrigin | null;
  redemptionOrigin: ProfileOrigin | null;
}

/** O que o cadastro diz da liquidez do instrumento. */
export interface RegistryLiquidity {
  /** Giro diário médio em R$ (campo da ficha). */
  dailyVolume: number | null;
  /** Dias depois do pedido até o dinheiro entrar (liquidação do resgate). */
  settlementDays: number | null;
  dayCount: DayCount | null;
}

/** Os prazos do fundo investido, quando ele está no cadastro de fundos. */
export interface InvestedFundTerms {
  condominium: string | null;
  redemptionSettlementDays: number | null;
  termsDayCount: string | null;
}

/** Os campos da ficha do instrumento que a liquidez lê. */
export const GIRO_FIELD = 'giro_diario_medio';
export const SETTLEMENT_FIELD = 'liquidacao_resgate_dias';
export const DAY_COUNT_FIELD = 'contagem_prazos';
export const FUND_CNPJ_FIELD = 'cnpj_fundo';

const dayCountOf = (value: unknown): DayCount | null =>
  value === 'uteis' || value === 'corridos' ? value : null;

const positive = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

const wholeDays = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;

/**
 * Lê o cadastro de um instrumento: o giro e o prazo da ficha; sem prazo na ficha, o do fundo
 * investido. Fundo fechado não tem resgate: nenhum prazo sai dele.
 */
export function registryLiquidity(input: {
  fields: Record<string, unknown>;
  fund: InvestedFundTerms | null;
}): RegistryLiquidity {
  const { fields, fund } = input;
  const fromFicha = wholeDays(fields[SETTLEMENT_FIELD]);
  if (fromFicha !== null) {
    return {
      dailyVolume: positive(fields[GIRO_FIELD]),
      settlementDays: fromFicha,
      dayCount: dayCountOf(fields[DAY_COUNT_FIELD]),
    };
  }
  const open = fund !== null && fund.condominium !== 'fechado';
  return {
    dailyVolume: positive(fields[GIRO_FIELD]),
    settlementDays: open ? fund.redemptionSettlementDays : null,
    dayCount: open ? dayCountOf(fund.termsDayCount) : null,
  };
}

/**
 * O perfil que vale: o ajuste manual primeiro, o cadastro no que faltar. O prazo do cadastro é
 * contado a partir de `asOf` (dias úteis viram corridos pelo calendário). Nulo quando nem o
 * ajuste nem o cadastro dizem nada.
 */
export function resolveProfile(input: {
  manual: LiquidityProfile | null;
  registry: RegistryLiquidity | null;
  asOf: string;
}): ResolvedProfile | null {
  const { manual, registry, asOf } = input;
  const registryDays =
    registry && registry.settlementDays !== null
      ? redemptionHorizon({
          asOf,
          quotaDays: 0,
          settlementDays: registry.settlementDays,
          dayCount: registry.dayCount,
        })
      : null;

  const manualVolume = manual?.dailyVolume ?? null;
  const manualDays = manual?.redemptionDays ?? null;
  const dailyVolume = manualVolume ?? registry?.dailyVolume ?? null;
  const redemptionDays = manualDays ?? registryDays;
  if (dailyVolume === null && redemptionDays === null) return null;
  return {
    dailyVolume,
    redemptionDays,
    dailyVolumeOrigin: manualVolume !== null ? 'manual' : dailyVolume !== null ? 'cadastro' : null,
    redemptionOrigin: manualDays !== null ? 'manual' : redemptionDays !== null ? 'cadastro' : null,
  };
}
