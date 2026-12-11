import { apiFetch } from '@/shared/lib/api';

import {
  breachDetailResponseSchema,
  breachesResponseSchema,
  createdResponseSchema,
  exceptionResponseSchema,
  overviewResponseSchema,
  rulesResponseSchema,
  runResultSchema,
  settingsResponseSchema,
  type Breach,
  type BreachDetail,
  type ComplianceOverview,
  type RuleBody,
  type RulesCatalog,
  type RunResult,
  type SettingRow,
} from '../schemas/compliance.schemas';

const BASE = '/investment/compliance';

const post = (path: string, body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    fallbackError,
  });

export async function getOverview(): Promise<ComplianceOverview> {
  const body = await apiFetch<unknown>(`${BASE}/overview`, {
    fallbackError: 'Não foi possível carregar o enquadramento.',
  });
  return overviewResponseSchema.parse(body).enquadramento;
}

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

export async function listBreaches(query: URLSearchParams): Promise<Breach[]> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`${BASE}/breaches${suffix}`, {
    fallbackError: 'Não foi possível carregar os rompimentos.',
  });
  return breachesResponseSchema.parse(body).rompimentos;
}

export async function getBreach(id: string): Promise<BreachDetail> {
  const body = await apiFetch<unknown>(`${BASE}/breaches/${encodeURIComponent(id)}`, {
    fallbackError: 'Não foi possível carregar o rompimento.',
  });
  return breachDetailResponseSchema.parse(body).rompimento;
}

export async function requestException(
  id: string,
  input: { motivo: string; valida_ate: string }
): Promise<string> {
  const body = await post(
    `/breaches/${encodeURIComponent(id)}/exception`,
    input,
    'O pedido de exceção não foi enviado.'
  );
  return exceptionResponseSchema.parse(body).pedido_id;
}

export async function getRules(): Promise<RulesCatalog> {
  const body = await apiFetch<unknown>(`${BASE}/rules`, {
    fallbackError: 'Não foi possível carregar as regras.',
  });
  return rulesResponseSchema.parse(body);
}

export async function createRule(input: RuleBody): Promise<string> {
  const body = await post('/rules', input, 'A regra não foi cadastrada.');
  return createdResponseSchema.parse(body).id;
}

export async function endRule(id: string, until: string): Promise<void> {
  await post(`/rules/${encodeURIComponent(id)}/end`, { ate: until }, 'A regra não foi encerrada.');
}

export async function getSettings(): Promise<SettingRow[]> {
  const body = await apiFetch<unknown>(`${BASE}/settings`, {
    fallbackError: 'Não foi possível carregar a configuração.',
  });
  return settingsResponseSchema.parse(body).configuracoes;
}

export async function saveSetting(input: {
  fundo_id: string;
  base: string;
  perfil: string;
  nota: string;
  vigencia_desde: string;
}): Promise<string> {
  const body = await post('/settings', input, 'A configuração não foi salva.');
  return createdResponseSchema.parse(body).id;
}
