import type { ComparisonRow } from '../schemas/funds.schemas';

export type ComparisonFilter = 'mudou' | 'entrou' | 'saiu' | 'alterado' | 'todos';

export const COMPARISON_LABELS: Record<ComparisonRow['categoria'], string> = {
  entrou: 'Entrou',
  saiu: 'Saiu',
  alterado: 'Alterado',
  igual: 'Igual',
};

export const CHANGE_LABELS: Record<ComparisonRow['mudancas'][number], string> = {
  quantidade: 'Quantidade',
  preco: 'Preço',
  valor: 'Valor',
};

/**
 * A ordem de leitura da comparação: o maior valor primeiro (o de hoje; o que saiu vale o da
 * anterior). Devolve uma cópia; valor igual mantém a ordem da API.
 */
export function byComparisonValueDesc(rows: ComparisonRow[]): ComparisonRow[] {
  const valueOf = (row: ComparisonRow) => row.hoje?.valor ?? row.anterior?.valor ?? 0;
  return [...rows].sort((a, b) => valueOf(b) - valueOf(a));
}

/** As linhas da comparação que a visão escolhida mostra, na ordem em que vieram. */
export function filterComparison(rows: ComparisonRow[], filter: ComparisonFilter): ComparisonRow[] {
  if (filter === 'todos') return rows;
  if (filter === 'mudou') return rows.filter((row) => row.categoria !== 'igual');
  return rows.filter((row) => row.categoria === filter);
}

/** Uma taxa em % ao ano (já em pontos percentuais): "1,000%". Sem valor, "—". */
export function fundsRateLabel(value: number | null, digits = 2, signed = false): string {
  if (value === null || Number.isNaN(value)) return '—';
  const text = `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
  return signed && value > 0 ? `+${text}` : text;
}

/** A competência (AAAA-MM) de uma data ISO. */
export const monthOf = (isoDate: string): string => isoDate.slice(0, 7);

/** "ter., 03/11/2026": o dia da semana e a data, sem passar por fuso horário. */
export function weekdayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day, 12)).toLocaleDateString('pt-BR', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  const text = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${text}`;
}
