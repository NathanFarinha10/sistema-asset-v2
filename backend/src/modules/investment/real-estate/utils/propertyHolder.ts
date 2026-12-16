import type { PropertyEntry } from './realEstateView';

/**
 * O fundo que tem o imóvel: o da última aparição própria dele nas carteiras (a mesma regra da visão
 * dos imóveis, `buildRealEstateView`). O imóvel que nunca esteve numa carteira não tem fundo e,
 * por isso, não pertence a gestora nenhuma. Função pura: o escopo por gestora decide a partir dele.
 */
export function holderFundOf(entries: readonly PropertyEntry[]): string | null {
  const own = entries.filter((entry) => entry.exposure === 'propria');
  if (own.length === 0) return null;
  const lastDate = own.reduce((max, entry) => (entry.date > max ? entry.date : max), own[0].date);
  return own.find((entry) => entry.date === lastDate)?.fundId ?? null;
}
