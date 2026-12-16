import type { RequestHandler } from 'express';

import { assertFundsInScope } from '@shared/database/managerScope';

import { getManagerScope } from './attachManagerScope';

/**
 * A guarda de fundo (escopo por gestora, fase 2): a rota que recebe o id de um fundo só o aceita se
 * o fundo for de uma gestora da pessoa (ou se ela vê todas). Fora disso, 403 `FORA_DA_GESTORA`.
 * Cada rota declara onde o id do fundo viaja (a guarda não adivinha: o `:id` de uma rota pode ser
 * de um fundo ou de outra coisa). Vem depois de `authenticate`; não serve para `router.param`, que
 * roda antes dele.
 */

export interface FundRefs {
  /** Nomes dos parâmetros de caminho que trazem o id do fundo (`:fundId`, `:id` num router de fundo). */
  params?: readonly string[];
  /** Nomes dos parâmetros de query (`?fundo=`); aceita lista separada por vírgula. */
  query?: readonly string[];
  /** Nomes dos campos do corpo da requisição (`fundo_id`). */
  body?: readonly string[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Os valores que parecem id de fundo; o que não é uuid o Zod da rota recusa, não a guarda. */
function idsIn(value: unknown): string[] {
  if (typeof value === 'string')
    return value
      .split(',')
      .map((part) => part.trim())
      .filter((part) => UUID.test(part));
  if (Array.isArray(value)) return value.flatMap(idsIn);
  return [];
}

/** Os ids de fundo que a requisição cita, nos lugares declarados. Pura: é o que os testes cobrem. */
export function fundIdsOfRequest(
  source: { params?: unknown; query?: unknown; body?: unknown },
  refs: FundRefs,
): string[] {
  const pick = (bag: unknown, names: readonly string[] | undefined) =>
    bag && typeof bag === 'object'
      ? (names ?? []).flatMap((name) => idsIn((bag as Record<string, unknown>)[name]))
      : [];
  return [
    ...new Set([
      ...pick(source.params, refs.params),
      ...pick(source.query, refs.query),
      ...pick(source.body, refs.body),
    ]),
  ];
}

/** A guarda como middleware de rota ou de router: confere os ids citados em `refs`. */
export function guardFundScope(refs: FundRefs): RequestHandler {
  return async (req, _res, next) => {
    try {
      await assertFundsInScope(await getManagerScope(req), fundIdsOfRequest(req, refs));
      next();
    } catch (error) {
      next(error);
    }
  };
}
