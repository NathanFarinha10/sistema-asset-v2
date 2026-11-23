/**
 * A taxa informada dá para usar numa média, ou é outra coisa disfarçada de taxa? O `coupom` do
 * XML nem sempre é taxa: no HGI ATIV vieram 107,40 e 167,75, e a taxa média da carteira saía
 * "146,44%" (pacote pagina-fundo, armadilha 3). Promovido a `shared/` porque o pré-trade e a
 * Análise do fundo filtram pela mesma régua.
 */

/** Teto de taxa (cupom ou spread) que ainda faz sentido num papel de carteira (% a.a.). */
export const MAX_PLAUSIBLE_RATE = 60;

/** Teto do "% do índice" (108 = 108% do CDI): acima disso, não é % do índice. */
export const MAX_PLAUSIBLE_INDEX_PCT = 400;

export function isPlausibleRate(rate: number | null | undefined): boolean {
  return rate != null && Number.isFinite(rate) && rate >= 0 && rate <= MAX_PLAUSIBLE_RATE;
}

export function isPlausibleIndexPct(pct: number | null | undefined): boolean {
  return pct != null && Number.isFinite(pct) && pct > 0 && pct <= MAX_PLAUSIBLE_INDEX_PCT;
}
