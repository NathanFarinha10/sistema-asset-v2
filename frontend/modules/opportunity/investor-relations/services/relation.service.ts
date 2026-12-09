import { apiFetch } from '@/shared/lib/api';

import {
  dashboardSchema,
  optionsSchema,
  partyDetailSchema,
  partyListSchema,
  partySearchSchema,
  peopleSchema,
  type PartyDetail,
  type PartyItem,
  type RelationDashboard,
  type RelationOptions,
  type RelationshipStatus,
} from '../schemas/relation.schemas';

const BASE = '/opportunity/investor-relations';

const get = (path: string, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, { fallbackError });
const send = <T>(method: string, path: string, body: unknown, fallbackError: string) =>
  apiFetch<T>(`${BASE}${path}`, { method, body: JSON.stringify(body), fallbackError });

export const getOptions = async (): Promise<RelationOptions> =>
  optionsSchema.parse(await get('/options', 'Não foi possível carregar as opções.'));

export const getDashboard = async (): Promise<RelationDashboard> =>
  dashboardSchema.parse(await get('/dashboard', 'Não foi possível carregar o painel.'));

/**
 * Todas as relações, as do funil e as dos cadastros; os filtros e a divisão em abas são aplicados
 * no cliente, sobre esta lista.
 */
export async function listParties(): Promise<PartyItem[]> {
  return partyListSchema.parse(await get('/parties', 'Não foi possível carregar as relações.'))
    .relacoes;
}

export async function getParty(id: string): Promise<PartyDetail> {
  return partyDetailSchema.parse(
    await get(`/parties/${id}`, 'Não foi possível carregar a relação.')
  ).relacao;
}

/** As pessoas do Cadastro mestre, para ligar a relação a uma delas. */
export async function searchPeople(term: string) {
  const body = peopleSchema.parse(
    await get(`/people?busca=${encodeURIComponent(term)}`, 'Não foi possível buscar pessoas.')
  );
  return body.pessoas.map((p) => ({ id: p.id, label: p.nome, detail: p.documento ?? undefined }));
}

/** As relações pelo nome. */
export async function searchParties(term: string) {
  const body = partySearchSchema.parse(
    await get(`/search?busca=${encodeURIComponent(term)}`, 'Não foi possível buscar relações.')
  );
  return body.relacoes.map((p) => ({ id: p.id, label: p.nome, detail: p.documento ?? undefined }));
}

export interface PartyInput {
  /** prospeccao (padrão) nasce no funil; cadastro entra direto no cadastro, como ativa. */
  entrada?: 'prospeccao' | 'cadastro';
  nome: string;
  documento: string | null;
  pessoa_id: string | null;
  tipo_player: string;
  instituicoes: string[];
  areas: string[];
  classificacao: string | null;
  origem: string | null;
  site: string | null;
  cidade: string | null;
  responsavel_id: string | null;
  observacoes: string | null;
}

export async function createParty(input: PartyInput): Promise<string> {
  const body = await send<{ id: string }>(
    'POST',
    '/parties',
    input,
    'Não foi possível cadastrar a relação.'
  );
  return body.id;
}

export async function updateParty(id: string, input: Partial<PartyInput>) {
  await send('PATCH', `/parties/${id}`, input, 'Não foi possível salvar a relação.');
}

export async function moveParty(
  id: string,
  input: { etapa: string; motivo?: string; nota?: string }
) {
  await send('POST', `/parties/${id}/stage`, input, 'Não foi possível mudar a etapa.');
}

/** Ativa ou inativa uma relação cadastrada; inativar pede o motivo. */
export async function setStatus(
  id: string,
  input: { situacao: RelationshipStatus; motivo?: string }
) {
  await send('POST', `/parties/${id}/status`, input, 'Não foi possível mudar a situação.');
}

/** Exclui a relação duplicada ou lançada por engano; é exclusão lógica, com o motivo guardado. */
export async function deleteParty(id: string, motivo: string) {
  await send('POST', `/parties/${id}/delete`, { motivo }, 'Não foi possível excluir o cadastro.');
}

export interface ContactInput {
  nome: string;
  cargo: string | null;
  email: string | null;
  telefone: string | null;
  principal: boolean;
}

export async function addContact(partyId: string, input: ContactInput) {
  await send('POST', `/parties/${partyId}/contacts`, input, 'Não foi possível salvar o contato.');
}

export async function endContact(id: string) {
  await send('POST', `/contacts/${id}/end`, {}, 'Não foi possível encerrar o contato.');
}

export async function addInteraction(
  partyId: string,
  input: { tipo: string; resumo: string; data?: string; contato_id?: string | null }
) {
  await send(
    'POST',
    `/parties/${partyId}/interactions`,
    input,
    'Não foi possível registrar a interação.'
  );
}
