import { apiFetch } from '@/shared/lib/api';

import {
  benchmarksResponseSchema,
  classResponseSchema,
  createBenchmarkResponseSchema,
  rankingResponseSchema,
  type BenchmarksCatalog,
  type ClassPerformance,
  type CreateBenchmarkBody,
  type Ranking,
} from '../schemas/performance.schemas';

const BASE = '/investment/performance';

const dateQuery = (asOf: string | null) => (asOf ? `?data=${encodeURIComponent(asOf)}` : '');

export async function getRanking(asOf: string | null): Promise<Ranking> {
  const body = await apiFetch<unknown>(`${BASE}/ranking${dateQuery(asOf)}`, {
    fallbackError: 'Não foi possível carregar o ranking de performance.',
  });
  return rankingResponseSchema.parse(body).performance;
}

export async function getClassPerformance(
  id: string,
  asOf: string | null
): Promise<ClassPerformance> {
  const body = await apiFetch<unknown>(
    `${BASE}/classes/${encodeURIComponent(id)}${dateQuery(asOf)}`,
    { fallbackError: 'Não foi possível carregar a performance da classe.' }
  );
  return classResponseSchema.parse(body).classe;
}

export async function getBenchmarks(): Promise<BenchmarksCatalog> {
  const body = await apiFetch<unknown>(`${BASE}/benchmarks`, {
    fallbackError: 'Não foi possível carregar os benchmarks.',
  });
  return benchmarksResponseSchema.parse(body);
}

/** Cadastra o benchmark; o anterior da classe é encerrado na véspera. */
export async function createBenchmark(body: CreateBenchmarkBody): Promise<string> {
  const result = await apiFetch<unknown>(`${BASE}/benchmarks`, {
    method: 'POST',
    body: JSON.stringify(body),
    fallbackError: 'O benchmark não foi cadastrado.',
  });
  return createBenchmarkResponseSchema.parse(result).id;
}

/** Encerra o benchmark vigente (hoje, quando não se informa a data). */
export async function endBenchmark(id: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/benchmarks/${encodeURIComponent(id)}/end`, {
    method: 'POST',
    body: JSON.stringify({}),
    fallbackError: 'O benchmark não foi encerrado.',
  });
}
