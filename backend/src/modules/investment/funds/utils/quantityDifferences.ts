/**
 * As diferenças de quantidade entre carteiras vizinhas de uma subclasse (pacote
 * taxas-provisoes-extrato, ponto de investigação, não movimentação).
 *
 * O sistema anterior chamava isso de "negociação detectada" e a gravava como compra e venda. Aqui
 * a diferença continua sendo só diferença: uma redução ou um aumento de quantidade entre duas
 * carteiras, com o valor aproximado ao PU. Operação nasce de boleta ou de evento (AGENTS.md, regra
 * de dado 1); a diferença é o que se investiga quando não há uma nem outro.
 */

import type { ComparisonRow } from './portfolioComparison';

export const DIFFERENCES_VERSION = '1.0.0';

export interface QuantityDifference {
  key: string;
  description: string;
  instrumentId: string | null;
  /** `reducao`: a quantidade caiu; `aumento`: subiu. */
  direction: 'reducao' | 'aumento';
  /**
   * `alterado`: o papel está nas duas carteiras e a quantidade mudou. `entrou` e `saiu`: o
   * papel só está numa delas (pode ser a linha que o XML não identificou, e não uma operação).
   */
  presence: 'alterado' | 'entrou' | 'saiu';
  quantityDelta: number;
  unitPrice: number | null;
  /** Variação × PU: uma ordem de grandeza. */
  approxValue: number | null;
}

export interface DifferenceGroup {
  date: string;
  previousDate: string;
  items: QuantityDifference[];
  /**
   * A soma dos valores aproximados do dia, só dos papéis que estão nas duas carteiras: o que entra
   * ou sai por inteiro pode ser uma linha sem identificação e não entra na soma.
   */
  approxNet: number;
}

/** Abaixo disto a quantidade não mudou (ponto flutuante). */
const EPSILON = 1e-6;

/** As linhas cuja quantidade mudou entre as duas carteiras, a maior em valor primeiro. */
export function quantityDifferences(rows: ComparisonRow[]): QuantityDifference[] {
  return rows
    .filter((row) => row.quantityDelta !== null && Math.abs(row.quantityDelta) > EPSILON)
    .map((row): QuantityDifference => {
      const delta = row.quantityDelta as number;
      return {
        key: row.key,
        description: row.description,
        instrumentId: row.instrumentId,
        direction: delta < 0 ? 'reducao' : 'aumento',
        presence:
          row.category === 'entrou' ? 'entrou' : row.category === 'saiu' ? 'saiu' : 'alterado',
        quantityDelta: delta,
        unitPrice: row.current?.unitPrice ?? row.previous?.unitPrice ?? null,
        approxValue: row.quantityDeltaValue,
      };
    })
    .sort(
      (a, b) =>
        Math.abs(b.approxValue ?? 0) - Math.abs(a.approxValue ?? 0) ||
        a.description.localeCompare(b.description),
    );
}

/** Agrupa por dia: um grupo por carteira que difere da anterior, o mais recente primeiro. */
export function groupDifferences(
  pairs: { date: string; previousDate: string; rows: ComparisonRow[] }[],
): DifferenceGroup[] {
  return pairs
    .map((pair) => {
      const items = quantityDifferences(pair.rows);
      return {
        date: pair.date,
        previousDate: pair.previousDate,
        items,
        approxNet: items
          .filter((item) => item.presence === 'alterado')
          .reduce((sum, item) => sum + (item.approxValue ?? 0), 0),
      };
    })
    .filter((group) => group.items.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
}
