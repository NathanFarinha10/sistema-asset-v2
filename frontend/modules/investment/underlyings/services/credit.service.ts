import { apiFetch } from '@/shared/lib/api';

import {
  creditDetailSchema,
  creditListSchema,
  latestAssessmentSchema,
  methodologySchema,
  seriesSchema,
  simulationSchema,
  type CreditDetail,
  type CreditList,
  type CreditSeries,
  type LatestAssessment,
  type Methodology,
  type Simulation,
} from '../schemas/credit.schemas';

const BASE = '/investment/underlyings';

const withQuery = (path: string, query?: URLSearchParams) => {
  const text = query?.toString();
  return `${BASE}${path}${text ? `?${text}` : ''}`;
};

/** As CCIs com o que a servicer diz delas e o rating e a provisão da última execução. */
export async function listCredits(query: URLSearchParams): Promise<CreditList> {
  const body = await apiFetch<unknown>(withQuery('', query), {
    fallbackError: 'Não foi possível carregar os lastros de crédito.',
  });
  return creditListSchema.parse(body);
}

export async function getCredit(id: string, query: URLSearchParams): Promise<CreditDetail> {
  const body = await apiFetch<unknown>(withQuery(`/${id}`, query), {
    fallbackError: 'Não foi possível carregar o lastro.',
  });
  return creditDetailSchema.parse(body);
}

/** O resumo da carteira na última execução do motor. */
export async function getLatestAssessment(): Promise<LatestAssessment> {
  const body = await apiFetch<unknown>(withQuery('/assessments/latest'), {
    fallbackError: 'Não foi possível carregar a última execução do motor de crédito.',
  });
  return latestAssessmentSchema.parse(body);
}

export async function getMethodology(): Promise<Methodology> {
  const body = await apiFetch<unknown>(withQuery('/methodology'), {
    fallbackError: 'Não foi possível carregar a metodologia de crédito.',
  });
  return methodologySchema.parse(body);
}

export async function getCreditSeries(query: URLSearchParams): Promise<CreditSeries> {
  const body = await apiFetch<unknown>(withQuery('/series', query), {
    fallbackError: 'Não foi possível carregar a série de inadimplência.',
  });
  return seriesSchema.parse(body);
}

/** Simula a provisão movendo devedores de faixa; não grava nada. */
export async function simulateProvision(scenarios: Record<string, string>): Promise<Simulation> {
  const body = await apiFetch<unknown>(withQuery('/simulation'), {
    method: 'POST',
    body: JSON.stringify({ cenarios: scenarios }),
    fallbackError: 'Não foi possível simular a provisão.',
  });
  return simulationSchema.parse(body);
}
