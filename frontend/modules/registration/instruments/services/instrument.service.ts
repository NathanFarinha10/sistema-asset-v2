import { apiFetch, apiFetchBlob } from '@/shared/lib/api';

import {
  instrumentDetailResponseSchema,
  instrumentListResponseSchema,
  instrumentRecordResponseSchema,
  type InstrumentDetail,
  type InstrumentListResponse,
  type InstrumentRecord,
} from '../schemas/instrument.schemas';
import {
  lineDraftResponseSchema,
  prospectDraftSchema,
  type LineDraft,
  type ProspectDraft,
} from '../schemas/lineDraft.schemas';
import {
  ownershipResponseSchema,
  type InstrumentOwnership,
  type OwnershipPayload,
} from '../schemas/ownership.schemas';
import {
  documentsResponseSchema,
  profileResponseSchema,
  type InstrumentDocument,
  type InstrumentProfile,
} from '../schemas/profile.schemas';

/** A lista do cadastro de instrumentos, com filtros, pendências e paginação. */
export async function listInstruments(query: URLSearchParams): Promise<InstrumentListResponse> {
  const body = await apiFetch<unknown>(`/registration/instruments?${query.toString()}`, {
    fallbackError: 'Não foi possível carregar os instrumentos.',
  });
  return instrumentListResponseSchema.parse(body);
}

/** Um instrumento, na data e no conhecimento do contexto da URL. */
export async function getInstrument(
  id: string,
  context: URLSearchParams
): Promise<InstrumentDetail> {
  const suffix = context.toString() ? `?${context.toString()}` : '';
  const body = await apiFetch<unknown>(`/registration/instruments/${id}${suffix}`, {
    fallbackError: 'Não foi possível carregar o instrumento.',
  });
  return instrumentDetailResponseSchema.parse(body).instrumento;
}

const BASE = '/registration/instruments';

/** O rascunho do "Novo instrumento" a partir da linha sem par de uma carteira. */
export async function getLineDraft(positionId: string, line: number): Promise<LineDraft> {
  const query = new URLSearchParams({ carteira: positionId, linha: String(line) });
  const body = await apiFetch<unknown>(`${BASE}/draft?${query.toString()}`, {
    fallbackError: 'Não foi possível ler a linha da carteira.',
  });
  return lineDraftResponseSchema.parse(body);
}

export interface InstrumentPayload {
  nome?: string;
  categoria?: string;
  mesa?: string;
  emissor_cnpj?: string | null;
  observacoes?: string | null;
  vigente_desde?: string | null;
  identificadores?: { tipo: string; valor: string; fonte?: string }[];
  /** O ativo em análise de Oportunidades › Novos Ativos de onde o instrumento veio. */
  ativo_id?: string;
}

/** O Novo instrumento preenchido com um ativo em análise de Novos Ativos. */
export async function getProspectDraft(prospectId: string): Promise<ProspectDraft> {
  const body = await apiFetch<unknown>(
    `${BASE}/draft-from-prospect?ativo=${encodeURIComponent(prospectId)}`,
    { fallbackError: 'Não foi possível ler o ativo em análise.' }
  );
  return prospectDraftSchema.parse(body);
}

const post = <T>(path: string, body: unknown, fallbackError: string) =>
  apiFetch<T>(`${BASE}${path}`, { method: 'POST', body: JSON.stringify(body), fallbackError });

export async function createInstrument(payload: InstrumentPayload): Promise<string> {
  const body = await post<{ id: string }>('', payload, 'Não foi possível criar o instrumento.');
  return body.id;
}

/** Edita só o que mudou: campo ausente não muda; `null` limpa. */
export async function updateInstrument(id: string, payload: InstrumentPayload): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    fallbackError: 'Não foi possível salvar o instrumento.',
  });
}

/** A ficha de edição: identificadores com id, histórico, onde é usado e uniões. */
export async function getInstrumentRecord(id: string): Promise<InstrumentRecord> {
  const body = await apiFetch<unknown>(`${BASE}/${id}/record`, {
    fallbackError: 'Não foi possível carregar a ficha do instrumento.',
  });
  return instrumentRecordResponseSchema.parse(body).ficha;
}

export async function addIdentifier(
  id: string,
  identifier: { tipo: string; valor: string; fonte?: string }
): Promise<void> {
  await post(`/${id}/identifiers`, identifier, 'Não foi possível acrescentar o identificador.');
}

export async function endIdentifier(id: string, identifierId: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}/identifiers/${identifierId}/end`, {
    method: 'POST',
    fallbackError: 'Não foi possível encerrar o identificador.',
  });
}

/** Pede a união: este cadastro sai e tudo passa para o destino. Outra pessoa aprova. */
export async function requestMerge(id: string, destinoId: string, motivo: string): Promise<void> {
  await post(`/${id}/merge`, { destino_id: destinoId, motivo }, 'Não foi possível pedir a união.');
}

export async function decideProposal(
  proposalId: string,
  decision: { decisao: 'unir' | 'rejeitar'; destino_id: string | null; motivo: string }
): Promise<void> {
  await post(
    `/union-proposals/${proposalId}/decision`,
    decision,
    'Não foi possível registrar a decisão.'
  );
}

/** Pede a separação: desfazer uma união registrada. Outra pessoa aprova. */
export async function requestSplit(mergeId: string, motivo: string): Promise<void> {
  await post(`/merges/${mergeId}/split`, { motivo }, 'Não foi possível pedir a separação.');
}

/** Busca no cadastro, para escolher o cadastro que fica numa união. */
export async function searchInstruments(
  term: string
): Promise<{ id: string; label: string; detail: string | null }[]> {
  const query = new URLSearchParams({ busca: term, por_pagina: '20' });
  const list = await listInstruments(query);
  return list.instrumentos.map((row) => ({
    id: row.id,
    label: row.nome,
    detail: row.identificadores[0]?.valor ?? null,
  }));
}

/* --------------------------------- ficha por tipo e documentos --------------------------------- */

export async function getInstrumentProfile(id: string): Promise<InstrumentProfile> {
  const body = await apiFetch<unknown>(`${BASE}/${id}/profile`, {
    fallbackError: 'Não foi possível carregar a ficha.',
  });
  return profileResponseSchema.parse(body).ficha;
}

/** Edita só o que mudou na ficha; `null` limpa o campo. */
export async function updateInstrumentProfile(
  id: string,
  campos: Record<string, unknown>,
  vigenteDesde: string | null
): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}/profile`, {
    method: 'PATCH',
    body: JSON.stringify({ campos, vigente_desde: vigenteDesde }),
    fallbackError: 'Não foi possível salvar a ficha.',
  });
}

export async function listInstrumentDocuments(id: string): Promise<InstrumentDocument[]> {
  const body = await apiFetch<unknown>(`${BASE}/${id}/documents`, {
    fallbackError: 'Não foi possível carregar os documentos.',
  });
  return documentsResponseSchema.parse(body).documentos;
}

export async function addInstrumentDocument(
  id: string,
  input: { tipo: string; titulo: string; data_ref: string; validade: string },
  file: File
): Promise<void> {
  const data = new FormData();
  data.set('tipo', input.tipo);
  data.set('titulo', input.titulo);
  data.set('data_ref', input.data_ref);
  if (input.validade) data.set('validade', input.validade);
  data.set('arquivo', file);
  await apiFetch<unknown>(`${BASE}/${id}/documents`, {
    method: 'POST',
    body: data,
    fallbackError: 'Não foi possível guardar o documento.',
  });
}

export function downloadInstrumentDocument(documentId: string): Promise<Blob> {
  return apiFetchBlob(`${BASE}/documents/${documentId}/file`, {
    fallbackError: 'Não foi possível baixar o arquivo.',
  });
}

export async function withdrawInstrumentDocument(documentId: string, motivo: string) {
  await post(
    `/documents/${documentId}/withdraw`,
    { motivo },
    'Não foi possível retirar o documento.'
  );
}

/* ------------------------------------ quadro societário ------------------------------------ */

/** Quem detém o instrumento, o que ele detém e o histórico das trocas. */
export async function getInstrumentOwnership(id: string): Promise<InstrumentOwnership> {
  const body = await apiFetch<unknown>(`${BASE}/${id}/ownership`, {
    fallbackError: 'Não foi possível carregar o quadro societário.',
  });
  return ownershipResponseSchema.parse(body);
}

/** Troca o quadro societário: a lista substitui a que valia, e a anterior fica no histórico. */
export async function updateInstrumentOwnership(
  id: string,
  payload: OwnershipPayload
): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}/ownership`, {
    method: 'PUT',
    body: JSON.stringify(payload),
    fallbackError: 'Não foi possível salvar o quadro societário.',
  });
}

/** Encerra um cadastro criado à mão que ninguém usa; o histórico fica. */
export async function endInstrument(id: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}/end`, {
    method: 'POST',
    fallbackError: 'Não foi possível encerrar o cadastro.',
  });
}
