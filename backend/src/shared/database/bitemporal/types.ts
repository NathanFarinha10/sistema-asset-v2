/**
 * Linha de uma tabela bitemporal (ADR 0004).
 *
 * - Vigência `[validFrom, validTo)`: quando o fato valeu.
 * - Conhecimento `[knownFrom, knownTo)`: quando o sistema passou a saber dele.
 *
 * Os intervalos são semiabertos e `null` no fim significa "em aberto". Uma linha nunca
 * é apagada: corrigir é fechar o conhecimento da linha antiga e abrir linhas novas.
 */
export interface BitemporalRow<T> {
  rowId: string;
  entityId: string;
  data: T;
  validFrom: Date;
  validTo: Date | null;
  knownFrom: Date;
  knownTo: Date | null;
}

/** Linha ainda sem `rowId`, como sai de um plano de escrita. */
export type NewBitemporalRow<T> = Omit<BitemporalRow<T>, 'rowId'>;

/** "Vigente em `validAt`, como sabíamos em `knownAt`" (`?data=` e `?conhecido=`). */
export interface AsOf {
  validAt: Date;
  knownAt: Date;
}

/**
 * O que uma escrita faz no banco: fechar o conhecimento de linhas existentes e inserir
 * linhas novas. O repository aplica o plano numa única transação.
 */
export interface WritePlan<T> {
  closeKnowledge: { rowId: string; knownTo: Date }[];
  insert: NewBitemporalRow<T>[];
}
