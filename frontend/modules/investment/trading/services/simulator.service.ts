import { apiFetch } from '@/shared/lib/api';

import {
  scenarioIdSchema,
  scenarioListSchema,
  simulationResultSchema,
  simulatorContextSchema,
  type ScenarioBody,
  type SimulationBody,
} from '../schemas/simulator.schemas';

const BASE = '/investment/trading/simulator';

const send = (path: string, method: 'POST' | 'PUT', body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, { method, body: JSON.stringify(body), fallbackError });

export async function getSimulatorContext(classId: string, asOf: string | null) {
  const query = new URLSearchParams({ classe_id: classId });
  if (asOf) query.set('data', asOf);
  const body = await apiFetch<unknown>(`${BASE}/context?${query.toString()}`, {
    fallbackError: 'Não foi possível carregar a carteira da subclasse.',
  });
  return simulatorContextSchema.parse(body).contexto;
}

export async function runSimulation(form: SimulationBody) {
  const body = await send('/run', 'POST', form, 'Não foi possível simular as operações.');
  return simulationResultSchema.parse(body).simulacao;
}

export async function listScenarios(classId: string | null) {
  const query = classId ? `?${new URLSearchParams({ classe_id: classId }).toString()}` : '';
  const body = await apiFetch<unknown>(`${BASE}/scenarios${query}`, {
    fallbackError: 'Não foi possível carregar os cenários salvos.',
  });
  return scenarioListSchema.parse(body).cenarios;
}

export async function createScenario(form: ScenarioBody): Promise<string> {
  const body = await send('/scenarios', 'POST', form, 'Não foi possível salvar o cenário.');
  return scenarioIdSchema.parse(body).cenario_id;
}

export async function updateScenario(
  id: string,
  patch: Partial<Omit<ScenarioBody, 'classe_id'>>
): Promise<string> {
  const body = await send(`/scenarios/${id}`, 'PUT', patch, 'Não foi possível salvar o cenário.');
  return scenarioIdSchema.parse(body).cenario_id;
}

export async function archiveScenario(id: string): Promise<string> {
  const body = await apiFetch<unknown>(`${BASE}/scenarios/${id}/archive`, {
    method: 'POST',
    body: JSON.stringify({}),
    fallbackError: 'Não foi possível arquivar o cenário.',
  });
  return scenarioIdSchema.parse(body).cenario_id;
}
