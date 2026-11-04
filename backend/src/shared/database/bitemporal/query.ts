import type { AsOf } from './types';

/**
 * Filtro "vigente em `validAt`, como sabíamos em `knownAt`" para o `where` do Prisma em
 * qualquer tabela bitemporal (colunas `validFrom`, `validTo`, `knownFrom`, `knownTo`).
 * É a mesma regra de `findAsOf`, só que no banco: intervalos semiabertos e `null` aberto.
 */
export function asOfWhere(asOf: AsOf) {
  return {
    validFrom: { lte: asOf.validAt },
    knownFrom: { lte: asOf.knownAt },
    AND: [
      { OR: [{ validTo: null }, { validTo: { gt: asOf.validAt } }] },
      { OR: [{ knownTo: null }, { knownTo: { gt: asOf.knownAt } }] },
    ],
  };
}

/**
 * O `AsOf` a partir do contexto da URL (`?data=` e `?conhecido=`, em AAAA-MM-DD). A data
 * de referência vale o dia inteiro; ausente = agora.
 */
export function asOfFromDates(
  validOn: string | undefined,
  knownOn: string | undefined,
  now: Date,
): AsOf {
  const endOfDay = (day: string): Date => new Date(`${day}T23:59:59.999Z`);
  return {
    validAt: validOn ? endOfDay(validOn) : now,
    knownAt: knownOn ? endOfDay(knownOn) : now,
  };
}
