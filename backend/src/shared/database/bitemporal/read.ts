import type { AsOf, BitemporalRow } from './types';

function contains(from: Date, to: Date | null, at: Date): boolean {
  return from.getTime() <= at.getTime() && (to === null || at.getTime() < to.getTime());
}

export function isValidAt<T>(row: BitemporalRow<T>, at: Date): boolean {
  return contains(row.validFrom, row.validTo, at);
}

export function isKnownAt<T>(row: BitemporalRow<T>, at: Date): boolean {
  return contains(row.knownFrom, row.knownTo, at);
}

/** Linhas que o sistema conhece em `knownAt`, com qualquer vigência. */
export function knownRowsAt<T>(rows: BitemporalRow<T>[], knownAt: Date): BitemporalRow<T>[] {
  return rows.filter((row) => isKnownAt(row, knownAt));
}

/**
 * Leitura padrão de uma entidade: a linha vigente em `validAt`, como sabíamos em `knownAt`.
 * Devolve `null` quando a entidade não valia (ou ainda não era conhecida) nessa data.
 */
export function findAsOf<T>(
  rows: BitemporalRow<T>[],
  entityId: string,
  asOf: AsOf,
): BitemporalRow<T> | null {
  return (
    rows.find(
      (row) =>
        row.entityId === entityId && isKnownAt(row, asOf.knownAt) && isValidAt(row, asOf.validAt),
    ) ?? null
  );
}

/** A mesma leitura para todas as entidades de uma tabela, uma linha por entidade. */
export function listAsOf<T>(rows: BitemporalRow<T>[], asOf: AsOf): BitemporalRow<T>[] {
  return rows.filter((row) => isKnownAt(row, asOf.knownAt) && isValidAt(row, asOf.validAt));
}
