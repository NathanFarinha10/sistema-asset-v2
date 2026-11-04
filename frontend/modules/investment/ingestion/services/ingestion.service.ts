import { apiFetch } from '@/shared/lib/api';

import {
  fileDetailResponseSchema,
  fileListResponseSchema,
  positionDetailResponseSchema,
  previewResponseSchema,
  sendResponseSchema,
  type FileDetail,
  type FileListResponse,
  type PositionDetail,
  type Preview,
  type SendResult,
} from '../schemas/ingestion.schemas';

const BASE = '/investment/ingestion';

export async function listFiles(query: URLSearchParams): Promise<FileListResponse> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`${BASE}/files${suffix}`, {
    fallbackError: 'Não foi possível carregar os arquivos recebidos.',
  });
  return fileListResponseSchema.parse(body);
}

export async function getFile(id: string): Promise<FileDetail> {
  const body = await apiFetch<unknown>(`${BASE}/files/${id}`, {
    fallbackError: 'Não foi possível carregar o arquivo.',
  });
  return fileDetailResponseSchema.parse(body).arquivo;
}

export async function getPosition(id: string): Promise<PositionDetail> {
  const body = await apiFetch<unknown>(`${BASE}/positions/${id}`, {
    fallbackError: 'Não foi possível carregar a carteira.',
  });
  return positionDetailResponseSchema.parse(body).carteira;
}

const asForm = (file: File) => {
  const form = new FormData();
  form.append('arquivo', file);
  return form;
};

/** Lê e casa com o cadastro sem guardar nada. */
export async function previewFile(file: File): Promise<Preview> {
  const body = await apiFetch<unknown>(`${BASE}/preview`, {
    method: 'POST',
    body: asForm(file),
    fallbackError: 'Não foi possível ler o arquivo.',
  });
  return previewResponseSchema.parse(body).previa;
}

/** Guarda o bruto e roda o pipeline. */
export async function sendFile(file: File): Promise<SendResult> {
  const body = await apiFetch<unknown>(`${BASE}/files`, {
    method: 'POST',
    body: asForm(file),
    fallbackError: 'Não foi possível enviar o arquivo.',
  });
  return sendResponseSchema.parse(body).envio;
}

/** Lê de novo o mesmo bruto, com o leitor e o cadastro de agora. */
export async function reprocessFile(id: string): Promise<SendResult> {
  const body = await apiFetch<unknown>(`${BASE}/files/${id}/reprocess`, {
    method: 'POST',
    fallbackError: 'Não foi possível reprocessar o arquivo.',
  });
  return sendResponseSchema.parse(body).envio;
}
