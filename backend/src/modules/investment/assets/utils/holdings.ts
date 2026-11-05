/**
 * Quem detém cada ativo, a partir da última carteira de cada classe (função pura).
 *
 * - O total de um ativo soma só a exposição **própria**. A participação intra-fundo (uma classe
 *   com cota de outra classe do mesmo fundo) aparece entre os detentores, mas fica fora do
 *   total, para o mesmo dinheiro não contar duas vezes.
 * - As carteiras podem ser de dias diferentes; o resumo diz de quando é a mais antiga e a mais
 *   nova, para ninguém ler a soma como foto de um dia só.
 */

export interface Holding {
  instrumentId: string;
  fundId: string;
  classId: string;
  positionId: string;
  date: string;
  source: string;
  quantity: number | null;
  unitPrice: number | null;
  marketValue: number;
  exposure: string;
}

export interface AssetSummary {
  instrumentId: string;
  /** Soma do valor das posições próprias. */
  marketValue: number;
  /** Soma das quantidades próprias; nula se alguma posição própria não tem quantidade. */
  quantity: number | null;
  funds: number;
  classes: number;
  oldestDate: string;
  newestDate: string;
  /** Há participação intra-fundo entre os detentores (fora do total). */
  intraFund: boolean;
}

export function summarizeHoldings(holdings: Holding[]): AssetSummary[] {
  const byInstrument = new Map<string, Holding[]>();
  for (const holding of holdings) {
    byInstrument.set(holding.instrumentId, [
      ...(byInstrument.get(holding.instrumentId) ?? []),
      holding,
    ]);
  }
  return [...byInstrument].map(([instrumentId, list]) => {
    const own = list.filter((h) => h.exposure === 'propria');
    const dates = list.map((h) => h.date).sort();
    return {
      instrumentId,
      marketValue: own.reduce((total, h) => total + h.marketValue, 0),
      quantity: own.some((h) => h.quantity === null)
        ? null
        : own.reduce((total, h) => total + (h.quantity ?? 0), 0),
      funds: new Set(list.map((h) => h.fundId)).size,
      classes: new Set(list.map((h) => h.classId)).size,
      oldestDate: dates[0],
      newestDate: dates[dates.length - 1],
      intraFund: list.some((h) => h.exposure !== 'propria'),
    };
  });
}
