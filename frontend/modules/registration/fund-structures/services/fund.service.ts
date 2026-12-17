import { apiFetch, apiFetchBlob } from '@/shared/lib/api';

import {
  createdSchema,
  feeTypesResponseSchema,
  feesResponseSchema,
  extraProvidersResponseSchema,
  fundDocumentsResponseSchema,
  usersResponseSchema,
  type ExtraProvider,
  type FeeType,
  type FundDocumentList,
  type FundDocumentForm,
  type FundFee,
  type FundUser,
} from '../schemas/fundExtras.schemas';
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
  /** Onde é listado; vale mais que `listado`. */
  listagem?: string | null;
  /** O id do usuário que é o gestor do fundo. */
  gestor_usuario_id?: string | null;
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

/** Encerra um fundo criado à mão que ainda não tem carteira, boleta nem operação. */
export async function endFund(id: string): Promise<void> {
  await send('POST', `/${id}/end`, undefined, 'Não foi possível encerrar o fundo.');
}

export interface ClassPayload {
  nome?: string;
  tipo?: string;
  isin?: string | null;
  taxas?: { gestao?: number | null; administracao?: number | null; custodia?: number | null };
  vigente_desde?: string | null;
  /** A ficha da subclasse: só os campos que mudaram; vazio = vale o do fundo. */
  ficha?: ClassSheetPayload;
}

export async function createClass(fundId: string, payload: ClassPayload): Promise<void> {
  await send('POST', `/${fundId}/classes`, payload, 'Não foi possível criar a subclasse.');
}

export async function updateClass(classId: string, payload: ClassPayload): Promise<void> {
  await send('PATCH', `/classes/${classId}`, payload, 'Não foi possível salvar a subclasse.');
}

export async function endClass(classId: string, encerradaEm: string): Promise<void> {
  await send(
    'POST',
    `/classes/${classId}/end`,
    { encerrada_em: encerradaEm },
    'Não foi possível encerrar a subclasse.'
  );
}

/** Pede a mudança do tipo da subclasse: outra pessoa aprova em Atividades › Aprovações. */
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

/* ------------------------------------ gestor, taxas e documentos ------------------------------------ */

/** Os usuários que se pode escolher como gestor do fundo. */
export async function listFundUsers(): Promise<FundUser[]> {
  const body = await apiFetch<unknown>(`${BASE}/users`, {
    fallbackError: 'Não foi possível carregar os usuários.',
  });
  return usersResponseSchema.parse(body).usuarios;
}

export async function listFeeTypes(): Promise<FeeType[]> {
  const body = await apiFetch<unknown>(`${BASE}/fee-types`, {
    fallbackError: 'Não foi possível carregar os tipos de taxa.',
  });
  return feeTypesResponseSchema.parse(body).tipos;
}

export async function createFeeType(nome: string): Promise<string> {
  const body = await send<unknown>(
    'POST',
    '/fee-types',
    { nome },
    'Não foi possível criar o tipo.'
  );
  return createdSchema.parse(body).id;
}

export async function updateFeeType(
  id: string,
  patch: { nome?: string; ativo?: boolean }
): Promise<void> {
  await send('PATCH', `/fee-types/${id}`, patch, 'Não foi possível salvar o tipo.');
}

export async function listFees(fundId: string): Promise<FundFee[]> {
  const body = await apiFetch<unknown>(`${BASE}/${fundId}/fees`, {
    fallbackError: 'Não foi possível carregar as taxas do fundo.',
  });
  return feesResponseSchema.parse(body).taxas;
}

/** O corpo da taxa: vazio é "sem valor" (nulo) e não vai o que não foi preenchido. */
export interface FeePayload {
  tipo_id: string;
  classe_id?: string;
  base: string;
  taxa: number | null;
  minimo_mensal: number | null;
  /** Os degraus dos primeiros meses: até o mês N vale esta taxa e/ou este mínimo. */
  condicoes_iniciais: { ate_mes: number; taxa: number | null; minimo_mensal: number | null }[];
  desde?: string;
  observacoes?: string;
}

export async function addFee(fundId: string, payload: FeePayload): Promise<string> {
  const body = await send<unknown>(
    'POST',
    `/${fundId}/fees`,
    payload,
    'Não foi possível registrar a taxa.'
  );
  return createdSchema.parse(body).id;
}

export async function endFee(feeId: string): Promise<void> {
  await send('POST', `/fees/${feeId}/end`, {}, 'Não foi possível encerrar a taxa.');
}

/* ------------------------------------ outros prestadores ------------------------------------ */

export async function listExtraProviders(fundId: string): Promise<ExtraProvider[]> {
  const body = await apiFetch<unknown>(`${BASE}/${fundId}/providers`, {
    fallbackError: 'Não foi possível carregar os outros prestadores do fundo.',
  });
  return extraProvidersResponseSchema.parse(body).prestadores;
}

export async function addExtraProvider(
  fundId: string,
  payload: { cargo: string; cnpj: string; nome: string; desde?: string }
): Promise<string> {
  const body = await send<unknown>(
    'POST',
    `/${fundId}/providers`,
    payload,
    'Não foi possível adicionar o prestador.'
  );
  return createdSchema.parse(body).id;
}

export async function endExtraProvider(providerId: string): Promise<void> {
  await send('POST', `/providers/${providerId}/end`, {}, 'Não foi possível encerrar o prestador.');
}

/** Os documentos que valem hoje; o resto (versões antigas, comunicados) é do Histórico do fundo. */
export async function listFundDocuments(fundId: string): Promise<FundDocumentList> {
  const body = await apiFetch<unknown>(`${BASE}/${fundId}/documents?exibir=vigentes`, {
    fallbackError: 'Não foi possível carregar os documentos do fundo.',
  });
  return fundDocumentsResponseSchema.parse(body);
}

export async function addFundDocument(
  fundId: string,
  form: FundDocumentForm,
  file: File
): Promise<void> {
  const data = new FormData();
  data.set('tipo', form.tipo);
  data.set('titulo', form.titulo);
  data.set('data_ref', form.data_ref);
  if (form.validade) data.set('validade', form.validade);
  data.set('arquivo', file);
  await apiFetch<unknown>(`${BASE}/${fundId}/documents`, {
    method: 'POST',
    body: data,
    fallbackError: 'Não foi possível guardar o documento.',
  });
}

export function downloadFundDocument(documentId: string): Promise<Blob> {
  return apiFetchBlob(`${BASE}/documents/${documentId}/file`, {
    fallbackError: 'Não foi possível baixar o arquivo.',
  });
}

export async function withdrawFundDocument(documentId: string, motivo: string): Promise<void> {
  await send(
    'POST',
    `/documents/${documentId}/withdraw`,
    { motivo },
    'Não foi possível retirar o documento.'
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
