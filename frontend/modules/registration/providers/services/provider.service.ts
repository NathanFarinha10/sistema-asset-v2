import { apiFetch, apiFetchBlob } from '@/shared/lib/api';

import {
  createdProviderSchema,
  createdSchema,
  providerDetailSchema,
  providerHistorySchema,
  providerListResponseSchema,
  type ContactForm,
  type ContractForm,
  type DocumentForm,
  type NewProviderForm,
  type ProviderDetail,
  type ProviderHistory,
  type ProviderListResponse,
} from '../schemas/provider.schemas';
import { contractPayload, type ProviderPayload } from '../utils/providerForm';

const BASE = '/registration/providers';

const withQuery = (path: string, query: URLSearchParams) =>
  query.toString() ? `${path}?${query.toString()}` : path;

/** Os campos vazios do formulário não vão: ausente não manda nada (o padrão vale). */
const compact = (form: Record<string, string>) =>
  Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ''));

export async function listProviders(query: URLSearchParams): Promise<ProviderListResponse> {
  const body = await apiFetch<unknown>(withQuery(BASE, query), {
    fallbackError: 'Não foi possível carregar os prestadores.',
  });
  return providerListResponseSchema.parse(body);
}

export async function getProvider(cnpj: string): Promise<ProviderDetail> {
  const body = await apiFetch<unknown>(`${BASE}/${cnpj}`, {
    fallbackError: 'Não foi possível carregar o prestador.',
  });
  return providerDetailSchema.parse(body);
}

export async function getProviderHistory(cnpj: string): Promise<ProviderHistory> {
  const body = await apiFetch<unknown>(`${BASE}/${cnpj}/history`, {
    fallbackError: 'Não foi possível carregar o histórico do prestador.',
  });
  return providerHistorySchema.parse(body).historico;
}

/** Cadastra pelo CNPJ e nome; devolve o CNPJ, só dígitos, para abrir a ficha. */
export async function createProvider(form: NewProviderForm): Promise<string> {
  const body = await apiFetch<unknown>(BASE, {
    method: 'POST',
    body: JSON.stringify({ cnpj: form.cnpj.replace(/\D/g, ''), nome: form.nome }),
    fallbackError: 'Não foi possível cadastrar o prestador.',
  });
  return createdProviderSchema.parse(body).cnpj;
}

export async function updateProvider(cnpj: string, payload: ProviderPayload): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${cnpj}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    fallbackError: 'Não foi possível salvar a ficha do prestador.',
  });
}

export async function addContact(cnpj: string, form: ContactForm): Promise<string> {
  const body = await apiFetch<unknown>(`${BASE}/${cnpj}/contacts`, {
    method: 'POST',
    body: JSON.stringify(compact(form)),
    fallbackError: 'Não foi possível registrar o contato.',
  });
  return createdSchema.parse(body).id;
}

export async function endContact(contactId: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/contacts/${contactId}/end`, {
    method: 'POST',
    body: JSON.stringify({}),
    fallbackError: 'Não foi possível encerrar o contato.',
  });
}

export async function addContract(cnpj: string, form: ContractForm): Promise<string> {
  const body = await apiFetch<unknown>(`${BASE}/${cnpj}/contracts`, {
    method: 'POST',
    body: JSON.stringify(contractPayload(form)),
    fallbackError: 'Não foi possível registrar o contrato.',
  });
  return createdSchema.parse(body).id;
}

export async function terminateContract(contractId: string, motivo: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/contracts/${contractId}/terminate`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível rescindir o contrato.',
  });
}

export async function addProviderDocument(
  cnpj: string,
  form: DocumentForm,
  file: File
): Promise<void> {
  const data = new FormData();
  data.set('tipo', form.tipo);
  data.set('titulo', form.titulo);
  data.set('data_ref', form.data_ref);
  if (form.validade) data.set('validade', form.validade);
  data.set('arquivo', file);
  await apiFetch<unknown>(`${BASE}/${cnpj}/documents`, {
    method: 'POST',
    body: data,
    fallbackError: 'Não foi possível guardar o documento.',
  });
}

export function downloadProviderDocument(documentId: string): Promise<Blob> {
  return apiFetchBlob(`${BASE}/documents/${documentId}/file`, {
    fallbackError: 'Não foi possível baixar o arquivo.',
  });
}

export async function withdrawProviderDocument(documentId: string, motivo: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/documents/${documentId}/withdraw`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível retirar o documento.',
  });
}
