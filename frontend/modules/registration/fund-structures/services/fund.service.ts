import { apiFetch } from '@/shared/lib/api';

import {
  fundDetailResponseSchema,
  fundDraftSchema,
  fundHistoryResponseSchema,
  fundListResponseSchema,
  type FundDetail,
  type FundDraft,
  type FundHistory,
  type FundListResponse,
} from '../schemas/fund.schemas';

const BASE = '/registration/funds';

const send = <T>(method: 'POST' | 'PATCH', path: string, body: unknown, fallbackError: string) =>
  apiFetch<T>(`${BASE}${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    fallbackError,
  });

export async function listFunds(query: URLSearchParams): Promise<FundListResponse> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`${BASE}${suffix}`, {
    fallbackError: 'Não foi possível carregar os fundos.',
  });
  return fundListResponseSchema.parse(body);
}

export async function getFund(id: string, context: URLSearchParams): Promise<FundDetail> {
  const suffix = context.toString() ? `?${context.toString()}` : '';
  const body = await apiFetch<unknown>(`${BASE}/${id}${suffix}`, {
    fallbackError: 'Não foi possível carregar o fundo.',
  });
  return fundDetailResponseSchema.parse(body).fundo;
}

export async function getFundHistory(id: string): Promise<FundHistory> {
  const body = await apiFetch<unknown>(`${BASE}/${id}/history`, {
    fallbackError: 'Não foi possível carregar o histórico do fundo.',
  });
  return fundHistoryResponseSchema.parse(body);
}

export type ProviderPayload = { cnpj: string | null; nome: string | null } | null;

/** A taxa de performance vai inteira (ela vale em bloco); `null` limpa. */
export type PerformancePayload = {
  taxa: number | null;
  regua: { forma: string; indice: string; valor: number | null } | null;
  periodicidade: string | null;
  metodo: string | null;
  linha_dagua: boolean | null;
} | null;

export interface FundSheetPayload {
  taxa_performance?: PerformancePayload;
  taxa_maxima_administracao?: number | null;
  taxa_saida?: number | null;
  classe_anbima?: string | null;
  publico_alvo?: string | null;
  tributacao?: string | null;
  agencia_rating?: ProviderPayload;
  minimos?: {
    aplicacao_inicial?: number | null;
    movimentacao?: number | null;
    saldo?: number | null;
  };
  inicio?: string | null;
  observacoes?: string | null;
}

export interface ClassSheetPayload {
  taxa_performance?: PerformancePayload;
  taxa_maxima_administracao?: number | null;
  taxa_saida?: number | null;
  publico_alvo?: string | null;
  tributacao?: string | null;
  prazos?: {
    aplicacao_cotizacao?: number | null;
    aplicacao_liquidacao?: number | null;
    resgate_cotizacao?: number | null;
    resgate_liquidacao?: number | null;
    contagem?: string | null;
  };
  observacoes?: string | null;
}

/** Os campos de escrita do fundo: ausente não muda; `null` limpa. */
export interface FundPayload {
  nome?: string;
  tipo_anbima?: string | null;
  gestora?: ProviderPayload;
  administrador?: ProviderPayload;
  custodiante?: ProviderPayload;
  auditor?: ProviderPayload;
  escriturador?: ProviderPayload;
  distribuidor?: ProviderPayload;
  listado?: boolean | null;
  ticker?: string | null;
  condominio?: string | null;
  taxas?: { gestao?: number | null; administracao?: number | null; custodia?: number | null };
  prazos?: {
    aplicacao_cotizacao?: number | null;
    aplicacao_liquidacao?: number | null;
    resgate_cotizacao?: number | null;
    resgate_liquidacao?: number | null;
    contagem?: string | null;
  };
  /** A ficha completa: só os campos que mudaram. */
  ficha?: FundSheetPayload;
  /** Os grupos conferidos e mantidos (a gestora achada pelo nome, por exemplo). */
  confirmar?: string[];
}

export async function createFund(
  cnpj: string,
  payload: FundPayload & { nome: string },
  singleClass: boolean,
  structuringId?: string
): Promise<string> {
  const body = await send<{ id: string }>(
    'POST',
    '',
    {
      cnpj,
      ...payload,
      classe_unica: singleClass,
      ...(structuringId ? { estruturacao_id: structuringId } : {}),
    },
    'Não foi possível criar o fundo.'
  );
  return body.id;
}

/** O Novo fundo preenchido com o que um fundo em estruturação de Oportunidades já sabe. */
export async function getFundDraft(structuringId: string): Promise<FundDraft> {
  const body = await apiFetch<unknown>(
    `${BASE}/draft?estruturacao=${encodeURIComponent(structuringId)}`,
    { fallbackError: 'Não foi possível ler o fundo em estruturação.' }
  );
  return fundDraftSchema.parse(body);
}

export async function updateFund(id: string, payload: FundPayload): Promise<void> {
  await send('PATCH', `/${id}`, payload, 'Não foi possível salvar o fundo.');
}

/** Encerra um fundo criado à mão que ainda não tem carteira, livro nem operação. */
export async function endFund(id: string): Promise<void> {
  await send('POST', `/${id}/end`, undefined, 'Não foi possível encerrar o fundo.');
}

export interface ClassPayload {
  nome?: string;
  tipo?: string;
  isin?: string | null;
  taxas?: { gestao?: number | null; administracao?: number | null; custodia?: number | null };
  vigente_desde?: string | null;
  /** A ficha da classe: só os campos que mudaram; vazio = vale o do fundo. */
  ficha?: ClassSheetPayload;
}

export async function createClass(fundId: string, payload: ClassPayload): Promise<void> {
  await send('POST', `/${fundId}/classes`, payload, 'Não foi possível criar a classe.');
}

export async function updateClass(classId: string, payload: ClassPayload): Promise<void> {
  await send('PATCH', `/classes/${classId}`, payload, 'Não foi possível salvar a classe.');
}

export async function endClass(classId: string, encerradaEm: string): Promise<void> {
  await send(
    'POST',
    `/classes/${classId}/end`,
    { encerrada_em: encerradaEm },
    'Não foi possível encerrar a classe.'
  );
}

/** Pede a mudança do tipo da classe: outra pessoa aprova em Atividades › Aprovações. */
export async function requestClassKind(
  classId: string,
  tipo: string,
  motivo: string
): Promise<void> {
  await send(
    'POST',
    `/classes/${classId}/kind`,
    { tipo, motivo },
    'Não foi possível pedir a mudança de tipo.'
  );
}

/* ------------------------------------ contas ------------------------------------ */

/** Os campos de escrita da conta: ausente não muda; `null` limpa. */
export interface AccountPayload {
  classe_id?: string | null;
  rotulo?: string;
  tipo?: string;
  banco_codigo?: string | null;
  banco_nome?: string | null;
  agencia?: string | null;
  conta?: string | null;
  digito?: string | null;
  tipo_de_conta?: string | null;
  moeda?: string;
  identificador?: string | null;
  principal?: boolean;
  observacoes?: string | null;
}

export async function createAccount(fundId: string, payload: AccountPayload): Promise<void> {
  await send('POST', `/${fundId}/accounts`, payload, 'Não foi possível criar a conta.');
}

export async function updateAccount(
  fundId: string,
  accountId: string,
  payload: AccountPayload
): Promise<void> {
  await send(
    'PATCH',
    `/${fundId}/accounts/${accountId}`,
    payload,
    'Não foi possível salvar a conta.'
  );
}

/** Encerra a conta numa data: ela deixa de valer, e o histórico fica. */
export async function endAccount(fundId: string, accountId: string, encerradaEm: string) {
  await send(
    'POST',
    `/${fundId}/accounts/${accountId}/end`,
    { encerrada_em: encerradaEm },
    'Não foi possível encerrar a conta.'
  );
}
