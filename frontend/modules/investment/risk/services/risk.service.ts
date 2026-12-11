import { apiFetch } from '@/shared/lib/api';

import {
  createdResponseSchema,
  fundDetailResponseSchema,
  overviewResponseSchema,
  runResultSchema,
  scenariosResponseSchema,
  type FundDetailData,
  type RiskOverview,
  type RunResult,
  type Scenario,
  type ScenarioBody,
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

export async function getFund(id: string): Promise<FundDetailData> {
  const body = await apiFetch<unknown>(`${BASE}/funds/${encodeURIComponent(id)}`, {
    fallbackError: 'Não foi possível carregar o fundo.',
  });
  return fundDetailResponseSchema.parse(body).fundo;
}

export async function getScenarios(): Promise<Scenario[]> {
  const body = await apiFetch<unknown>(`${BASE}/scenarios`, {
    fallbackError: 'Não foi possível carregar os cenários.',
  });
  return scenariosResponseSchema.parse(body).cenarios;
}

export async function createScenario(input: ScenarioBody): Promise<string> {
  const body = await post('/scenarios', input, 'O cenário não foi salvo.');
  return createdResponseSchema.parse(body).id;
}

export async function endScenario(id: string, until: string): Promise<void> {
  await post(
    `/scenarios/${encodeURIComponent(id)}/end`,
    { ate: until },
    'O cenário não foi encerrado.'
  );
}
