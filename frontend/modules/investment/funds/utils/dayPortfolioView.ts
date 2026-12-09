/**
 * A ordem de leitura da posição do dia: o maior valor primeiro (ativos e provisões). Devolve uma
 * cópia; a ordem do arquivo continua nos dados e na exportação. Valor igual mantém a ordem original.
 */
export function byValueDesc<T extends { valor: number }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => b.valor - a.valor);
}
