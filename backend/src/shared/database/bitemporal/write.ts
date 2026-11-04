import { AppError } from '@shared/errors';

import { knownRowsAt } from './read';
import type { BitemporalRow, NewBitemporalRow, WritePlan } from './types';

export interface RecordFactInput<T> {
  entityId: string;
  data: T;
  validFrom: Date;
  validTo?: Date | null;
  /** Momento em que o sistema passa a saber do fato; normalmente "agora". */
  knownAt: Date;
}

export interface EndValidityInput {
  entityId: string;
  validTo: Date;
  knownAt: Date;
}

const time = (date: Date | null): number => (date === null ? Infinity : date.getTime());

function overlaps(aFrom: Date, aTo: Date | null, bFrom: Date, bTo: Date | null): boolean {
  return aFrom.getTime() < time(bTo) && bFrom.getTime() < time(aTo);
}

function ensureInterval(validFrom: Date, validTo: Date | null): void {
  if (validTo !== null && validTo.getTime() <= validFrom.getTime()) {
    throw new AppError('A vigência termina antes de começar', 422, {
      code: 'INVALID_VALIDITY_INTERVAL',
    });
  }
}

/**
 * Os pedaços de uma linha antiga que ficam fora de `[cutFrom, cutTo)`. São reinseridos com o
 * conhecimento novo, para que a correção de um trecho não apague o resto da história.
 */
function remainders<T>(
  row: BitemporalRow<T>,
  cutFrom: Date,
  cutTo: Date | null,
  knownAt: Date,
): NewBitemporalRow<T>[] {
  const pieces: NewBitemporalRow<T>[] = [];
  const base = { entityId: row.entityId, data: row.data, knownFrom: knownAt, knownTo: null };

  if (row.validFrom.getTime() < cutFrom.getTime()) {
    pieces.push({ ...base, validFrom: row.validFrom, validTo: cutFrom });
  }
  if (cutTo !== null && cutTo.getTime() < time(row.validTo)) {
    pieces.push({ ...base, validFrom: cutTo, validTo: row.validTo });
  }
  return pieces;
}

/**
 * Plano para registrar (ou corrigir) o que valeu para uma entidade em `[validFrom, validTo)`.
 * As linhas conhecidas que se sobrepõem a esse trecho têm o conhecimento fechado em
 * `knownAt`; o que delas fica fora do trecho é reaberto, e o fato novo é inserido.
 * Nenhuma linha é apagada.
 */
export function planRecordFact<T>(
  rows: BitemporalRow<T>[],
  input: RecordFactInput<T>,
): WritePlan<T> {
  const validTo = input.validTo ?? null;
  ensureInterval(input.validFrom, validTo);

  const affected = knownRowsAt(rows, input.knownAt).filter(
    (row) =>
      row.entityId === input.entityId &&
      overlaps(row.validFrom, row.validTo, input.validFrom, validTo),
  );

  return {
    closeKnowledge: affected.map((row) => ({ rowId: row.rowId, knownTo: input.knownAt })),
    insert: [
      ...affected.flatMap((row) => remainders(row, input.validFrom, validTo, input.knownAt)),
      {
        entityId: input.entityId,
        data: input.data,
        validFrom: input.validFrom,
        validTo,
        knownFrom: input.knownAt,
        knownTo: null,
      },
    ],
  };
}

/**
 * Plano para encerrar a vigência de uma entidade em `validTo` — o equivalente bitemporal do
 * `DELETE`. O que valia antes continua consultável; depois de `validTo`, nada vale.
 */
export function planEndValidity<T>(
  rows: BitemporalRow<T>[],
  input: EndValidityInput,
): WritePlan<T> {
  const affected = knownRowsAt(rows, input.knownAt).filter(
    (row) => row.entityId === input.entityId && time(row.validTo) > input.validTo.getTime(),
  );

  if (affected.length === 0) {
    throw new AppError('Não há vigência aberta depois desta data', 409, {
      code: 'NO_OPEN_VALIDITY',
    });
  }

  return {
    closeKnowledge: affected.map((row) => ({ rowId: row.rowId, knownTo: input.knownAt })),
    insert: affected.flatMap((row) => remainders(row, input.validTo, null, input.knownAt)),
  };
}

/**
 * Aplica um plano sobre linhas em memória. É o que o repository faz no banco, numa
 * transação; aqui serve aos testes e a quem precisa simular uma correção.
 */
export function applyPlan<T>(
  rows: BitemporalRow<T>[],
  plan: WritePlan<T>,
  nextRowId: () => string,
): BitemporalRow<T>[] {
  const closing = new Map(plan.closeKnowledge.map((item) => [item.rowId, item.knownTo]));
  const updated = rows.map((row) =>
    closing.has(row.rowId) ? { ...row, knownTo: closing.get(row.rowId) ?? null } : row,
  );
  return [...updated, ...plan.insert.map((row) => ({ ...row, rowId: nextRowId() }))];
}
