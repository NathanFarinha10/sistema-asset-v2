import { apiFetch } from '@/shared/lib/api';

import {
  directoryResponseSchema,
  organizationResponseSchema,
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

/** As pessoas ativas, para escolher quem entra numa unidade. */
export async function listPeople(): Promise<{ id: string; nome: string }[]> {
  const body = await apiFetch<unknown>('/users/directory', {
    fallbackError: 'Não foi possível carregar as pessoas.',
  });
  return directoryResponseSchema.parse(body).usuarios;
}
