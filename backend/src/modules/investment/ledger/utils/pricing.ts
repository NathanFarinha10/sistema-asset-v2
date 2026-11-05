import type { PriceQuote } from '../types/ledger.types';

import type { Valuation } from './positionEngine';

/**
 * Hierarquia de preços e selo da cota gerencial (pacote livro-e-cota-gerencial, seção
 * "Preços"; ADR 0008). Função pura: recebe as observações de preço, a política e o dia, e
 * devolve o preço escolhido de cada ativo. A política é metodologia versionada: cada
 * execução grava a versão que usou.
 *
 * Hoje as observações são os PUs das carteiras de fonte do próprio fundo (XML do
 * administrador e memória de cálculo). B3, cota CVM e cota da casa entram como novas fontes
 * na mesma precedência, sem mudar o motor.
 */

/** Versão do motor (como escolhe); a política (o quê) tem a sua própria versão. */
export const PRICING_METHOD_VERSION = '1.0.0';

export interface PriceObservation {
  instrumentId: string;
  date: string;
  /** `xml_anbima`, `memoria_de_calculo` (e, adiante, `b3`, `cvm`, `cota_da_casa`). */
  source: string;
  price: number;
  /** Onde o preço foi lido (a carteira de fonte), para a proveniência. */
  ref: string | null;
}

export interface PricingPolicy {
  version: string;
  /** Precedência das fontes num mesmo dia, da mais forte para a mais fraca. */
  precedence: string[];
  /**
   * Cota de fundo da casa: a memória vence o PU do administrador. No XML de 03/08/2026, o
   * PU da Senior V veio com a cota da Mezanino I (armadilha 2).
   */
  houseFundPrecedence: string[];
  /** Preço mais velho que isso, em dias corridos, ainda vale, mas deixa a cota estimada. */
  staleAfterDays: number;
  /** Fontes cuja cota é a oficial (a do administrador). */
  officialSources: string[];
  /** Diferença máxima da cota gerencial para a oficial, em pontos-base (decisão de 05/11/2026). */
  toleranceBps: number;
}

export const PRICING_POLICY: PricingPolicy = {
  version: '1.0.0',
  precedence: ['xml_anbima', 'memoria_de_calculo'],
  houseFundPrecedence: ['memoria_de_calculo', 'xml_anbima'],
  // Sexta-feira usada na terça depois de um feriado na segunda: 4 dias, ainda atual.
  staleAfterDays: 4,
  officialSources: ['xml_anbima'],
  toleranceBps: 1,
};

export interface ChosenPrice extends PriceQuote {
  ref: string | null;
  /** Dias corridos entre o preço e o dia avaliado. */
  ageDays: number;
  stale: boolean;
}

export interface PricedInstrument {
  instrumentId: string;
  /** O emissor é um fundo da casa (cadastro: emissor ligado ao fundo). */
  houseFund: boolean;
}

const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * O preço de cada ativo no dia: a observação mais recente até o dia; no mesmo dia, a fonte
 * mais forte da precedência (fonte fora da lista fica por último). Preço negativo ou não
 * numérico é descartado. Ativo sem observação não aparece no mapa: a cota sai incompleta.
 */
export function choosePrices(
  observations: PriceObservation[],
  instruments: PricedInstrument[],
  day: string,
  policy: PricingPolicy = PRICING_POLICY,
): Map<string, ChosenPrice> {
  const chosen = new Map<string, ChosenPrice>();
  for (const instrument of instruments) {
    const order = instrument.houseFund ? policy.houseFundPrecedence : policy.precedence;
    const rank = (source: string) => {
      const index = order.indexOf(source);
      return index === -1 ? order.length : index;
    };
    const best = observations
      .filter(
        (o) =>
          o.instrumentId === instrument.instrumentId &&
          o.date <= day &&
          Number.isFinite(o.price) &&
          o.price >= 0,
      )
      .sort((a, b) => b.date.localeCompare(a.date) || rank(a.source) - rank(b.source))[0];
    if (!best) continue;
    const ageDays = daysBetween(best.date, day);
    chosen.set(instrument.instrumentId, {
      price: best.price,
      source: best.source,
      date: best.date,
      ref: best.ref,
      ageDays,
      stale: ageDays > policy.staleAfterDays,
    });
  }
  return chosen;
}

/* ------------------------------ selo da cota ------------------------------ */

/**
 * - `oficial`: confere com a cota do administrador dentro da tolerância;
 * - `quebra`: há cota oficial no dia e ela diverge;
 * - `estimado`: sem cota oficial, e algum preço é antigo;
 * - `gerencial`: sem cota oficial, com todos os preços atuais;
 * - `incompleta`: falta preço de algum ativo; não há cota.
 */
export const VALUATION_STATUSES = [
  'oficial',
  'quebra',
  'estimado',
  'gerencial',
  'incompleta',
] as const;
export type ValuationStatus = (typeof VALUATION_STATUSES)[number];

export interface OfficialQuota {
  source: string;
  date: string;
  quotaValue: number;
  netAssets: number;
  ref: string | null;
}

export interface QuotaCheck {
  status: ValuationStatus;
  /** (gerencial ÷ oficial − 1) em pontos-base; nulo sem cota oficial ou sem cota gerencial. */
  differenceBps: number | null;
  /** PL gerencial − PL oficial. */
  netAssetsDifference: number | null;
}

export function checkQuota(
  valuation: Pick<Valuation, 'quotaValue' | 'netAssets'>,
  stalePrices: number,
  official: OfficialQuota | null,
  policy: PricingPolicy = PRICING_POLICY,
): QuotaCheck {
  if (valuation.quotaValue === null) {
    return { status: 'incompleta', differenceBps: null, netAssetsDifference: null };
  }
  if (official && official.quotaValue > 0) {
    const differenceBps = (valuation.quotaValue / official.quotaValue - 1) * 10_000;
    return {
      status: Math.abs(differenceBps) <= policy.toleranceBps + 1e-9 ? 'oficial' : 'quebra',
      differenceBps,
      netAssetsDifference: valuation.netAssets - official.netAssets,
    };
  }
  return {
    status: stalePrices > 0 ? 'estimado' : 'gerencial',
    differenceBps: null,
    netAssetsDifference: null,
  };
}
