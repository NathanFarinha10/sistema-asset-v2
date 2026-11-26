import type { MonthlyIndex } from '../schemas/market.schemas';

/**
 * O quadro mensal como a tela o desenha: um ano por linha e um mês por coluna. As variações e o
 * acumulado do ano vêm prontos da API; aqui só se monta a grade.
 */

export const MONTH_LABELS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

export interface MonthlyCell {
  value: number;
  /** O CDI do mês em andamento: falta dia útil até o fim do mês. */
  partial: boolean;
}

export interface MonthlyRow {
  year: number;
  /** Doze células, de janeiro a dezembro; o mês sem ponto é nulo (vazio, e não zero). */
  cells: (MonthlyCell | null)[];
  /** O acumulado do ano com os meses que existem. */
  total: { value: number; partial: boolean } | null;
}

/** As linhas do quadro de um índice, do ano mais recente para o mais antigo. */
export function monthlyRows(index: MonthlyIndex): MonthlyRow[] {
  const byMonth = new Map(index.meses.map((m) => [m.mes, m]));
  return [...index.anos]
    .sort((a, b) => b.ano - a.ano)
    .map((year) => ({
      year: year.ano,
      cells: MONTH_LABELS.map((_, i) => {
        const month = byMonth.get(`${year.ano}-${String(i + 1).padStart(2, '0')}`);
        return month ? { value: month.valor, partial: month.parcial } : null;
      }),
      total: { value: year.valor, partial: year.parcial },
    }));
}

/** O aviso do mês em andamento ("CDI de 11/2026, até 12/11/2026"); nulo se não houver. */
export function partialNote(index: MonthlyIndex): string | null {
  const partial = index.meses.find((m) => m.parcial);
  if (!partial || !partial.ate) return null;
  const [year, month] = partial.mes.split('-');
  const [y, m, d] = partial.ate.split('-');
  return `${index.nome} de ${month}/${year}, até ${d}/${m}/${y}: mês em andamento.`;
}
