import type { ProvisionLineRow } from '../schemas/funds.schemas';

import type { ComparisonFilter } from './portfolioTools';

/** Os mesmos rótulos de filtro da Comparação Diária. */
export const PROVISION_FILTER_LABELS: Record<ComparisonFilter, string> = {
  mudou: 'Todas as Alterações',
  entrou: 'Entradas',
  saiu: 'Saídas',
  alterado: 'Variações',
  todos: 'Todos',
};

/** As provisões que a visão escolhida mostra, na ordem em que vieram (a pagar, maior valor). */
export function filterProvisionLines(
  rows: ProvisionLineRow[],
  filter: ComparisonFilter
): ProvisionLineRow[] {
  if (filter === 'todos') return rows;
  if (filter === 'mudou') return rows.filter((row) => row.situacao !== 'igual');
  return rows.filter((row) => row.situacao === filter);
}

/**
 * A identificação de agora do código, com o que acabou de ser salvo na tela por cima do que a API
 * trouxe (a identificação vale para o código do fundo em todas as datas, então vale para toda linha).
 */
export function aliasOf(
  code: string | null,
  fromApi: string | null,
  saved: Readonly<Record<string, string | null>>
): string | null {
  if (code === null) return null;
  return code in saved ? saved[code] : fromApi;
}
