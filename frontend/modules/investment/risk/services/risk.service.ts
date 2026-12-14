import { apiFetch } from '@/shared/lib/api';

import {
  fundDetailResponseSchema,
  overviewResponseSchema,
  runResultSchema,
  type FundDetailData,
  type RiskOverview,
  type RunResult,
} from '../schemas/risk.schemas';

const BASE = '/investment/risk';

const post = (path: string, body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    fallbackError,
  });

export async function getOverview(): Promise<RiskOverview> {
  const body = await apiFetch<unknown>(`${BASE}/overview`, {
    fallbackError: 'Não foi possível carregar o risco.',
  });
  return overviewResponseSchema.parse(body).risco;
}

/** Avalia o risco na data (hoje, se nula); com undId, só aquele fundo. */
export async function runAssessment(
  date: string | null,
  fundId: string | null = null
): Promise<RunResult> {
  const body = await post(
    '/runs',
    { ...(date ? { data: date } : {}), ...(fundId ? { fundo_id: fundId } : {}) },
    'A avaliação não rodou.'
  );
  return runResultSchema.parse(body);
}

/** O fundo com a última avaliação ou, com `asOf`, a gravada para essa data. */
export async function getFund(id: string, asOf: string | null = null): Promise<FundDetailData> {
  const query = asOf ? `?data=${encodeURIComponent(asOf)}` : '';
  const body = await apiFetch<unknown>(`${BASE}/funds/${encodeURIComponent(id)}${query}`, {
    fallbackError: 'Não foi possível carregar o fundo.',
  });
  return fundDetailResponseSchema.parse(body).fundo;
}
