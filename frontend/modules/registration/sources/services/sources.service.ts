import { apiFetch } from '@/shared/lib/api';

import {
  correspondencesResponseSchema,
  fundClassesSchema,
  fundOptionsSchema,
  instrumentOptionsSchema,
  sourcesResponseSchema,
  unmatchedResponseSchema,
  type CorrespondencePage,
  type EntityType,
  type SourceContract,
  type UnmatchedLine,
} from '../schemas/sources.schemas';

const BASE = '/registration/sources';

const post = (path: string, body: unknown, fallbackError: string) =>
  apiFetch<unknown>(path, {
    method: 'POST',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    fallbackError,
  });

export async function listSources(): Promise<SourceContract[]> {
  const body = await apiFetch<unknown>(BASE, {
    fallbackError: 'Não foi possível carregar as fontes.',
  });
  return sourcesResponseSchema.parse(body).fontes;
}

export async function listCorrespondences(query: URLSearchParams): Promise<CorrespondencePage> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`${BASE}/correspondences${suffix}`, {
    fallbackError: 'Não foi possível carregar as correspondências.',
  });
  return correspondencesResponseSchema.parse(body);
}

export async function listUnmatched(): Promise<UnmatchedLine[]> {
  const body = await apiFetch<unknown>(`${BASE}/unmatched`, {
    fallbackError: 'Não foi possível carregar as linhas sem par.',
  });
  return unmatchedResponseSchema.parse(body).linhas;
}

/**
 * Cria a correspondência no dono da entidade: o instrumento recebe qualquer tipo de
 * identificador; o fundo e a subclasse, o nome que uma fonte de arquivo dá a eles.
 */
export async function addCorrespondence(input: {
  entityType: EntityType;
  entityId: string;
  kind: string;
  value: string;
  source: string;
}): Promise<void> {
  const fallback = 'Não foi possível criar a correspondência.';
  if (input.entityType === 'instrumento') {
    await post(
      `/registration/instruments/${input.entityId}/identifiers`,
      {
        tipo: input.kind,
        valor: input.value,
        ...(input.kind === 'rotulo_fonte' ? { fonte: input.source } : {}),
      },
      fallback
    );
    return;
  }
  const owner = input.entityType === 'fundo' ? '' : '/classes';
  await post(
    `/registration/funds${owner}/${input.entityId}/labels`,
    { valor: input.value, fonte: input.source },
    fallback
  );
}

export async function endCorrespondence(row: {
  id: string;
  entidade_tipo: EntityType;
  entidade_id: string;
}): Promise<void> {
  const path =
    row.entidade_tipo === 'instrumento'
      ? `/registration/instruments/${row.entidade_id}/identifiers/${row.id}/end`
      : row.entidade_tipo === 'fundo'
        ? `/registration/funds/identifiers/${row.id}/end`
        : `/registration/funds/classes/identifiers/${row.id}/end`;
  await post(path, undefined, 'Não foi possível encerrar a correspondência.');
}

/** Reprocessa o arquivo bruto, para a linha casar com a correspondência nova. */
export async function reprocessFile(fileId: string): Promise<void> {
  await post(
    `/investment/ingestion/files/${fileId}/reprocess`,
    undefined,
    'A correspondência foi criada, mas o arquivo não pôde ser reprocessado.'
  );
}

export async function searchInstruments(
  term: string
): Promise<{ id: string; label: string; detail: string | null }[]> {
  const query = new URLSearchParams({ busca: term, por_pagina: '20' });
  const body = await apiFetch<unknown>(`/registration/instruments?${query.toString()}`, {
    fallbackError: 'Não foi possível buscar os instrumentos.',
  });
  return instrumentOptionsSchema.parse(body).instrumentos.map((row) => ({
    id: row.id,
    label: row.nome,
    detail: row.identificadores[0]?.valor ?? null,
  }));
}

export async function listFundOptions(): Promise<{ id: string; nome: string }[]> {
  const body = await apiFetch<unknown>('/registration/funds', {
    fallbackError: 'Não foi possível carregar os fundos.',
  });
  return fundOptionsSchema.parse(body).fundos;
}

export async function listClassOptions(fundId: string): Promise<{ id: string; nome: string }[]> {
  const body = await apiFetch<unknown>(`/registration/funds/${fundId}`, {
    fallbackError: 'Não foi possível carregar as subclasses do fundo.',
  });
  return fundClassesSchema
    .parse(body)
    .fundo.classes.filter((c) => !c.encerrada)
    .map(({ id, nome }) => ({ id, nome }));
}
