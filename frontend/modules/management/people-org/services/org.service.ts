import { apiFetch } from '@/shared/lib/api';

import {
  deskListResponseSchema,
  directoryResponseSchema,
  fundOptionsResponseSchema,
  organizationResponseSchema,
  type FundOption,
  type Organization,
} from '../schemas/org.schemas';

const BASE = '/management/organization';

const send = (path: string, method: 'POST' | 'PATCH', body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, { method, body: JSON.stringify(body ?? {}), fallbackError });

export async function getOrganization(): Promise<Organization> {
  const body = await apiFetch<unknown>(BASE, {
    fallbackError: 'Não foi possível carregar a organização.',
  });
  return organizationResponseSchema.parse(body);
}

export interface UnitBody {
  tipo?: string;
  nome?: string;
  mae_id?: string | null;
  cnpj?: string | null;
  tipo_area?: string | null;
  especialidade?: string | null;
  gestora_id?: string | null;
  descricao?: string | null;
}

export const createUnit = (body: UnitBody) =>
  send('/units', 'POST', body, 'Não foi possível criar a unidade.');
export const updateUnit = (id: string, body: UnitBody) =>
  send(`/units/${id}`, 'PATCH', body, 'Não foi possível salvar a unidade.');
export const closeUnit = (id: string) =>
  send(`/units/${id}/close`, 'POST', {}, 'Não foi possível encerrar a unidade.');

export const createJobTitle = (body: { nome: string; tipo_area?: string | null }) =>
  send('/job-titles', 'POST', body, 'Não foi possível criar o cargo.');
export const updateJobTitle = (id: string, body: { nome?: string; ativo?: boolean }) =>
  send(`/job-titles/${id}`, 'PATCH', body, 'Não foi possível salvar o cargo.');

export const addMember = (body: { usuario_id: string; unidade_id: string; cargo_id: string }) =>
  send('/memberships', 'POST', body, 'Não foi possível pôr a pessoa na unidade.');
export const endMember = (id: string) =>
  send(`/memberships/${id}/end`, 'POST', {}, 'Não foi possível tirar a pessoa da unidade.');

export const addDeskFund = (body: {
  mesa_id: string;
  fundo_id: string;
  papel: 'responsavel' | 'participante';
  parcela: number | null;
}) => send('/desk-funds', 'POST', body, 'Não foi possível ligar o fundo à mesa.');
export const endDeskFund = (id: string) =>
  send(`/desk-funds/${id}/end`, 'POST', {}, 'Não foi possível desligar o fundo.');

export interface DeskOption {
  slug: string;
  name: string;
  specialty: string | null;
}

/** As mesas vivas da organização, para o seletor de mesa e os filtros. */
export async function listDesks(): Promise<DeskOption[]> {
  const body = await apiFetch<unknown>(`${BASE}/desks`, {
    fallbackError: 'Não foi possível carregar as mesas.',
  });
  return deskListResponseSchema
    .parse(body)
    .mesas.map((m) => ({ slug: m.slug, name: m.nome, specialty: m.especialidade }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** As pessoas ativas, para escolher quem entra numa unidade. */
export async function listPeople(): Promise<{ id: string; nome: string }[]> {
  const body = await apiFetch<unknown>('/users/directory', {
    fallbackError: 'Não foi possível carregar as pessoas.',
  });
  return directoryResponseSchema.parse(body).usuarios;
}

/** Os fundos do cadastro, para ligar a uma mesa. */
export async function listFundOptions(): Promise<FundOption[]> {
  const body = await apiFetch<unknown>('/registration/funds', {
    fallbackError: 'Não foi possível carregar os fundos.',
  });
  return fundOptionsResponseSchema.parse(body).fundos;
}
