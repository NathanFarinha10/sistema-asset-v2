import { apiFetch, apiFetchBlob } from '@/shared/lib/api';

import {
  opportunityDetailSchema,
  opportunityListSchema,
  optionsSchema,
  partySearchSchema,
  peopleSchema,
  readingSchema,
  type FunnelReading,
  structuringDetailSchema,
  structuringListSchema,
  type Area,
  type OpportunityDetail,
  type OpportunityList,
  type PipelineOptions,
  type StructuringDetail,
  type StructuringItem,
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

/** As relações do cadastro de Relações com Investidores, para escolher o investidor do negócio. */
export async function searchParties(term: string) {
  const body = partySearchSchema.parse(
    await apiFetch<unknown>(
      `/opportunity/investor-relations/search?busca=${encodeURIComponent(term)}`,
      { fallbackError: 'Não foi possível buscar relações.' }
    )
  );
  return body.relacoes.map((p) => ({ id: p.id, label: p.nome, detail: p.documento ?? undefined }));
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
  /** A relação do cadastro de Relações com Investidores (funil de investidores). */
  parte_id: string | null;
  /** O cliente ou parceiro como texto (funil de fundos). */
  cliente: string | null;
  fundo_id: string | null;
  produto: string | null;
  valor_esperado: number | null;
  probabilidade_pct: number | null;
  previsao_fechamento: string | null;
  responsavel_id: string | null;
  /** A fila de Atividades que responde pela oportunidade de fundo (slug da área). */
  responsavel_fila: string | null;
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

/** Atribui a oportunidade de fundo a uma pessoa ou fila; o novo responsável ganha uma atividade. */
export async function assignOpportunity(
  id: string,
  input: { userId: string | null; queue: string | null; note: string }
) {
  await send(
    'POST',
    `/opportunities/${id}/assign`,
    {
      responsavel_id: input.userId ?? undefined,
      responsavel_fila: input.queue ?? undefined,
      nota: input.note.trim() ? input.note.trim() : undefined,
    },
    'Não foi possível atribuir a oportunidade.'
  );
}

/** Exclui a oportunidade duplicada ou lançada por engano; é exclusão lógica, com o motivo guardado. */
export async function deleteOpportunity(id: string, motivo: string) {
  await send(
    'POST',
    `/opportunities/${id}/delete`,
    { motivo },
    'Não foi possível excluir o cadastro.'
  );
}

export async function moveOpportunity(
  id: string,
  input: { etapa: string; motivo: string; nota: string }
) {
  const text = (value: string) => (value.trim() ? value.trim() : undefined);
  await send(
    'POST',
    `/opportunities/${id}/stage`,
    {
      etapa: input.etapa,
      motivo: text(input.motivo),
      nota: text(input.nota),
    },
    'Não foi possível mudar a etapa.'
  );
}

/** Pede a aprovação de uma etapa a um usuário, que a decide em Atividades › Aprovações. */
export async function requestApproval(
  id: string,
  input: { etapa: string; aprovacao: string; approverId: string; note: string }
) {
  await send(
    'POST',
    `/opportunities/${id}/approvals`,
    {
      etapa: input.etapa,
      aprovacao: input.aprovacao,
      aprovador_id: input.approverId,
      nota: input.note.trim() ? input.note.trim() : undefined,
    },
    'Não foi possível pedir a aprovação.'
  );
}

export async function revokeApproval(approvalId: string, reason: string) {
  await send(
    'POST',
    `/approvals/${approvalId}/revoke`,
    { motivo: reason.trim() },
    'Não foi possível revogar a aprovação.'
  );
}

/** Marca ou desmarca um item do checklist da etapa. */
export async function setChecklistItem(
  id: string,
  input: { etapa: string; item: string; feito: boolean }
) {
  await send(
    'POST',
    `/opportunities/${id}/checklist`,
    input,
    'Não foi possível salvar o item do checklist.'
  );
}

export async function getReading(area: Area): Promise<FunnelReading> {
  return readingSchema.parse(
    await get(`/opportunities/reading?area=${area}`, 'Não foi possível ler o funil.')
  );
}

export interface ViabilityClassInput {
  nome: string;
  tipo: string;
  valor_alvo: number | null;
  retorno_esperado: number | null;
  base_retorno: string | null;
}

export interface ViabilityInput {
  classes: ViabilityClassInput[];
  publico_alvo: string | null;
  taxa_administracao: number | null;
  taxa_performance: number | null;
  subordinacao_pct: number | null;
  captacao_minima: number | null;
  liquidez: string | null;
  lastro_garantias: string | null;
  valor_alvo: number | null;
  retorno_esperado: number | null;
  base_retorno: string | null;
  taxa_gestao: number | null;
  prazo_meses: number | null;
  parecer: string;
  justificativa: string;
  estudo_id: string | null;
}

export async function addViability(id: string, input: ViabilityInput) {
  await send(
    'POST',
    `/opportunities/${id}/viability`,
    input,
    'Não foi possível registrar a viabilidade.'
  );
}

/** De quem é o documento ou o participante: da oportunidade ou do fundo em estruturação. */
export interface Owner {
  kind: 'oportunidade' | 'estruturacao' | 'ativo';
  id: string;
}

const ownerPath = (owner: Owner) =>
  owner.kind === 'oportunidade'
    ? `/opportunities/${owner.id}`
    : owner.kind === 'ativo'
      ? `/prospects/${owner.id}`
      : `/structuring/${owner.id}`;

export async function addDocument(
  owner: Owner,
  input: { tipo: string; titulo: string; arquivo: File }
) {
  const form = new FormData();
  form.set('tipo', input.tipo);
  form.set('titulo', input.titulo);
  form.set('arquivo', input.arquivo);
  await apiFetch(`${BASE}${ownerPath(owner)}/documents`, {
    method: 'POST',
    body: form,
    fallbackError: 'Não foi possível enviar o documento.',
  });
}

export function downloadDocument(id: string): Promise<Blob> {
  return apiFetchBlob(`${BASE}/documents/${id}/file`, {
    fallbackError: 'Não foi possível baixar o arquivo.',
  });
}

export async function withdrawDocument(id: string, motivo: string) {
  await send(
    'POST',
    `/documents/${id}/withdraw`,
    { motivo },
    'Não foi possível retirar o documento.'
  );
}

export async function addParticipant(
  owner: Owner,
  input: { papel: string; pessoa_id: string; observacoes?: string }
) {
  await send(
    'POST',
    `${ownerPath(owner)}/participants`,
    input,
    'Não foi possível incluir o participante.'
  );
}

export async function removeParticipant(id: string) {
  await send('POST', `/participants/${id}/remove`, {}, 'Não foi possível retirar o participante.');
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

export async function updateStructuring(id: string, input: { fundo_id: string | null }) {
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
