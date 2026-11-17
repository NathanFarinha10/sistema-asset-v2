import { apiFetch } from '@/shared/lib/api';

import {
  operationalSchema,
  opportunityDetailSchema,
  opportunityListSchema,
  optionsSchema,
  peopleSchema,
  structuringDetailSchema,
  structuringListSchema,
  targetsSchema,
  type Area,
  type OperationalList,
  type OpportunityDetail,
  type OpportunityList,
  type PipelineOptions,
  type StructuringDetail,
  type StructuringItem,
  type TargetList,
} from '../schemas/pipeline.schemas';

const BASE = '/opportunity/pipelines';

const get = async (path: string, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, { fallbackError });
const send = <T>(method: string, path: string, body: unknown, fallbackError: string) =>
  apiFetch<T>(`${BASE}${path}`, { method, body: JSON.stringify(body), fallbackError });

export async function getOptions(): Promise<PipelineOptions> {
  return optionsSchema.parse(await get('/options', 'Não foi possível carregar as opções.'));
}

/** As pessoas do Cadastro, para escolher o cliente da oportunidade. */
export async function searchPeople(term: string) {
  const body = peopleSchema.parse(
    await get(`/people?busca=${encodeURIComponent(term)}`, 'Não foi possível buscar pessoas.')
  );
  return body.pessoas.map((p) => ({
    id: p.id,
    label: p.nome,
    detail: p.tipo === 'pj' ? 'Pessoa jurídica' : 'Pessoa física',
  }));
}

export async function listOpportunities(area: Area): Promise<OpportunityList> {
  return opportunityListSchema.parse(
    await get(`/opportunities?area=${area}`, 'Não foi possível carregar o funil.')
  );
}

export async function getOpportunity(id: string): Promise<OpportunityDetail> {
  return opportunityDetailSchema.parse(
    await get(`/opportunities/${id}`, 'Não foi possível carregar a oportunidade.')
  ).oportunidade;
}

export interface OpportunityInput {
  titulo: string;
  pessoa_id: string | null;
  fundo_id: string | null;
  produto: string | null;
  valor_esperado: number | null;
  probabilidade_pct: number | null;
  previsao_fechamento: string | null;
  responsavel_id: string | null;
  observacoes: string | null;
}

export async function createOpportunity(area: Area, input: OpportunityInput): Promise<string> {
  const body = await send<{ id: string }>(
    'POST',
    '/opportunities',
    { area, ...input },
    'Não foi possível criar a oportunidade.'
  );
  return body.id;
}

export async function updateOpportunity(id: string, input: Partial<OpportunityInput>) {
  await send('PATCH', `/opportunities/${id}`, input, 'Não foi possível salvar a oportunidade.');
}

export async function moveOpportunity(id: string, etapa: string, motivo: string, nota: string) {
  await send(
    'POST',
    `/opportunities/${id}/stage`,
    { etapa, ...(motivo.trim() ? { motivo } : {}), ...(nota.trim() ? { nota } : {}) },
    'Não foi possível mudar a etapa.'
  );
}

export async function listStructuring(area: Area): Promise<StructuringItem[]> {
  return structuringListSchema.parse(
    await get(`/structuring?area=${area}`, 'Não foi possível carregar a estruturação.')
  ).fundos;
}

export async function getStructuring(id: string): Promise<StructuringDetail> {
  return structuringDetailSchema.parse(
    await get(`/structuring/${id}`, 'Não foi possível carregar o fundo em estruturação.')
  ).estruturacao;
}

export async function createStructuring(
  area: Area,
  input: { nome: string; tipo: string; montante_alvo: number | null; responsavel_id: string | null }
): Promise<string> {
  const body = await send<{ id: string }>(
    'POST',
    '/structuring',
    { area, ...input },
    'Não foi possível criar o fundo em estruturação.'
  );
  return body.id;
}

export async function updateStructuring(
  id: string,
  input: { situacao?: string; fundo_id?: string | null }
) {
  await send('PATCH', `/structuring/${id}`, input, 'Não foi possível salvar.');
}

export async function updateActivity(
  id: string,
  input: {
    situacao?: 'pendente' | 'concluida';
    responsavel_id?: string | null;
    prazo?: string | null;
  }
) {
  await send(
    'POST',
    `/structuring/activities/${id}`,
    input,
    'Não foi possível salvar a atividade.'
  );
}

export async function listOperational(area: Area): Promise<OperationalList> {
  return operationalSchema.parse(
    await get(`/operational?area=${area}`, 'Não foi possível carregar os fundos operacionalizados.')
  );
}

export async function markOperational(area: Area, fundoId: string, observacoes: string) {
  await send(
    'POST',
    '/operational',
    { area, fundo_id: fundoId, ...(observacoes.trim() ? { observacoes } : {}) },
    'Não foi possível marcar o fundo.'
  );
}

export async function unmarkOperational(id: string) {
  await send('POST', `/operational/${id}/unmark`, {}, 'Não foi possível desmarcar o fundo.');
}

export async function listTargets(): Promise<TargetList> {
  return targetsSchema.parse(await get('/targets', 'Não foi possível carregar as metas.'));
}

export async function createTarget(input: {
  fundo_id: string;
  classe_id: string | null;
  meta: number;
  prazo: string | null;
}) {
  await send('POST', '/targets', input, 'Não foi possível criar a meta.');
}

export async function endTarget(id: string) {
  await send('POST', `/targets/${id}/end`, {}, 'Não foi possível encerrar a meta.');
}
