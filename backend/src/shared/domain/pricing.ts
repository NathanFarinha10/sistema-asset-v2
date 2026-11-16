/**
 * Hierarquia de preços e selo da cota gerencial (pacote livro-e-cota-gerencial, seção
 * "Preços"; ADR 0008). Função pura: recebe as observações de preço, a política e o dia, e
 * devolve o preço escolhido de cada ativo. A política é metodologia versionada: cada
 * execução grava a versão que usou. Promovido a `shared/`: a cota gerencial (livro) e
 * Backoffice › Preços leem a mesma hierarquia.
 *
 * As observações são os PUs das carteiras de fonte (XML do administrador e memória de cálculo)
 * e o preço manual aprovado (Backoffice › Preços, decisão do usuário de 16/11/2026: no dia em
 * que existe, vence as fontes). B3, cota CVM e cota da casa entram como novas fontes na mesma
 * precedência, sem mudar o motor.
 */

/** O preço escolhido: o valor, a fonte e a data da observação. */
export interface PriceQuote {
  price: number;
  source: string;
  date: string;
}

/** Versão do motor (como escolhe); a política (o quê) tem a sua própria versão. */
export const PRICING_METHOD_VERSION = '1.1.0';

/** A fonte do preço informado à mão e aprovado em Backoffice › Preços. */
export const MANUAL_PRICE_SOURCE = 'manual';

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
  /**
   * Variação contra o preço anterior, em %, acima da qual o preço fica "fora do padrão" em
   * Backoffice › Preços. Marca a linha, não bloqueia nada (decisão de 16/11/2026, a confirmar).
   */
  jumpPct: number;
}

export const PRICING_POLICY: PricingPolicy = {
  version: '1.1.0',
  precedence: [MANUAL_PRICE_SOURCE, 'xml_anbima', 'memoria_de_calculo'],
  houseFundPrecedence: [MANUAL_PRICE_SOURCE, 'memoria_de_calculo', 'xml_anbima'],
  // Sexta-feira usada na terça depois de um feriado na segunda: 4 dias, ainda atual.
  staleAfterDays: 4,
  officialSources: ['xml_anbima'],
  toleranceBps: 1,
  jumpPct: 5,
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

/* ------------------------------ conferência do preço ------------------------------ */

export type PriceFlag = 'sem_preco' | 'antigo' | 'fora_do_padrao' | 'manual';

export interface PriceCheck {
  chosen: ChosenPrice | null;
  /** O preço anterior ao escolhido (a observação mais recente de uma data anterior). */
  previous: ChosenPrice | null;
  /** (escolhido ÷ anterior − 1) em %; nulo sem anterior ou com anterior zero. */
  changePct: number | null;
  flags: PriceFlag[];
}

/**
 * O preço de um ativo no dia para Backoffice › Preços: o escolhido pela hierarquia, o anterior
 * e o que chama atenção — falta de preço, preço antigo, variação acima do limite da política e
 * preço manual.
 */
export function checkPrice(
  observations: PriceObservation[],
  instrument: PricedInstrument,
  day: string,
  policy: PricingPolicy = PRICING_POLICY,
): PriceCheck {
  const own = observations.filter((o) => o.instrumentId === instrument.instrumentId);
  const chosen = choosePrices(own, [instrument], day, policy).get(instrument.instrumentId) ?? null;
  if (!chosen) return { chosen: null, previous: null, changePct: null, flags: ['sem_preco'] };
  const earlier = own.filter((o) => o.date < chosen.date);
  const previous =
    choosePrices(earlier, [instrument], chosen.date, policy).get(instrument.instrumentId) ?? null;
  const changePct =
    previous && previous.price > 0 ? (chosen.price / previous.price - 1) * 100 : null;
  const flags: PriceFlag[] = [];
  if (chosen.stale) flags.push('antigo');
  if (changePct !== null && Math.abs(changePct) > policy.jumpPct + 1e-9) {
    flags.push('fora_do_padrao');
  }
  if (chosen.source === MANUAL_PRICE_SOURCE) flags.push('manual');
  return { chosen, previous, changePct, flags };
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
  valuation: { quotaValue: number | null; netAssets: number },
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
