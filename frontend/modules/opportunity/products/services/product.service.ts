import { apiFetch } from '@/shared/lib/api';

import {
  premissasSchema,
  projectionSchema,
  simulationDetailSchema,
  simulationListSchema,
  type Premissas,
  type Projection,
  type SimulationDetail,
  type SimulationList,
} from '../schemas/product.schemas';

const BASE = '/opportunity/products';

const post = <T>(path: string, body: unknown, fallbackError: string) =>
  apiFetch<T>(`${BASE}${path}`, { method: 'POST', body: JSON.stringify(body), fallbackError });

export async function listSimulations(archived: boolean): Promise<SimulationList> {
  const body = await apiFetch<unknown>(`${BASE}?arquivadas=${archived}`, {
    fallbackError: 'Não foi possível carregar as simulações.',
  });
  return simulationListSchema.parse(body);
}

/** A simulação numa versão (padrão: a última), com as premissas e o resultado. */
export async function getSimulation(id: string, version?: number): Promise<SimulationDetail> {
  const path = version ? `${BASE}/${id}/versions/${version}` : `${BASE}/${id}`;
  const body = await apiFetch<unknown>(path, {
    fallbackError: 'Não foi possível carregar a simulação.',
  });
  return simulationDetailSchema.parse(body).simulacao;
}

export async function getDefaults(tipo: 'FIDC' | 'FII'): Promise<Premissas> {
  const body = await apiFetch<{ premissas: unknown }>(`${BASE}/defaults?tipo=${tipo}`, {
    fallbackError: 'Não foi possível carregar as premissas padrão.',
  });
  return premissasSchema.parse(body.premissas);
}

/** Roda o motor sem gravar (a prévia). */
export async function runPreview(premissas: Premissas, metodologia: string): Promise<Projection> {
  const body = await post<{ projecao: unknown }>(
    '/run',
    { premissas, metodologia },
    'Não foi possível calcular.'
  );
  return projectionSchema.parse(body.projecao);
}

export async function createSimulation(
  nome: string,
  premissas: Premissas,
  metodologia: string
): Promise<string> {
  const body = await post<{ id: string }>(
    '',
    { nome, premissas, metodologia },
    'Não foi possível criar a simulação.'
  );
  return body.id;
}

export async function saveVersion(
  id: string,
  premissas: Premissas,
  metodologia: string,
  nota: string
): Promise<number> {
  const body = await post<{ versao: number }>(
    `/${id}/versions`,
    { premissas, metodologia, ...(nota.trim() ? { nota: nota.trim() } : {}) },
    'Não foi possível salvar a versão.'
  );
  return body.versao;
}

export async function setArchived(id: string, archived: boolean): Promise<void> {
  await post(
    `/${id}/${archived ? 'archive' : 'unarchive'}`,
    {},
    archived ? 'Não foi possível arquivar.' : 'Não foi possível desarquivar.'
  );
}
