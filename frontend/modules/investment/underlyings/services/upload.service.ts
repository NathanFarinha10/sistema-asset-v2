import { apiFetch, apiFetchBlob } from '@/shared/lib/api';

import {
  paymentsSeriesSchema,
  uploadAnalysisSchema,
  uploadBatchesSchema,
  uploadOutcomeSchema,
  type PaymentsSeries,
  type UploadAnalysis,
  type UploadBatches,
  type UploadOutcome,
} from '../schemas/upload.schemas';

const BASE = '/investment/underlyings';

/** Os dois arquivos que alimentam o painel: o mensal da servicer e o de pagamentos. */
export type UploadKind = 'servicer' | 'pagamentos';
export type PaymentLayout = 'parcelas' | 'mensal';

const PATHS: Record<UploadKind, { files: string; template: string }> = {
  servicer: { files: `${BASE}/servicer-files`, template: `${BASE}/servicer-files/template` },
  pagamentos: { files: `${BASE}/payments/files`, template: `${BASE}/payments/template` },
};

/** O que acompanha o arquivo no envio; só vai o que foi informado. */
export interface UploadOptions {
  formato?: PaymentLayout | null;
  mapeamento?: Record<string, string> | null;
  dataBase?: string | null;
  veiculoPadrao?: string | null;
}

function formOf(file: File, options: UploadOptions): FormData {
  const form = new FormData();
  form.append('arquivo', file);
  if (options.formato) form.append('formato', options.formato);
  if (options.mapeamento && Object.keys(options.mapeamento).length > 0) {
    form.append('mapeamento', JSON.stringify(options.mapeamento));
  }
  if (options.dataBase) form.append('data_base', options.dataBase);
  if (options.veiculoPadrao) form.append('veiculo_padrao', options.veiculoPadrao);
  return form;
}

/** Lê o arquivo e mostra o que a gravação faria, sem gravar nada. */
export async function previewUpload(
  kind: UploadKind,
  file: File,
  options: UploadOptions = {}
): Promise<UploadAnalysis> {
  const body = await apiFetch<unknown>(`${PATHS[kind].files}/preview`, {
    method: 'POST',
    body: formOf(file, options),
    fallbackError: 'Não foi possível ler o arquivo.',
  });
  return uploadAnalysisSchema.parse(body);
}

/** Guarda o bruto e grava; o mapeamento precisa ter sido confirmado. */
export async function sendUpload(
  kind: UploadKind,
  file: File,
  options: UploadOptions
): Promise<UploadOutcome> {
  const body = await apiFetch<unknown>(PATHS[kind].files, {
    method: 'POST',
    body: formOf(file, options),
    fallbackError: 'Não foi possível enviar o arquivo.',
  });
  return uploadOutcomeSchema.parse(body);
}

export async function listUploadBatches(kind: UploadKind, limit = 10): Promise<UploadBatches> {
  const body = await apiFetch<unknown>(`${PATHS[kind].files}?limite=${limit}`, {
    fallbackError: 'Não foi possível carregar os arquivos enviados.',
  });
  return uploadBatchesSchema.parse(body);
}

export async function reprocessUploadBatch(kind: UploadKind, id: string): Promise<UploadOutcome> {
  const body = await apiFetch<unknown>(`${PATHS[kind].files}/${id}/reprocess`, {
    method: 'POST',
    fallbackError: 'Não foi possível reprocessar o arquivo.',
  });
  return uploadOutcomeSchema.parse(body);
}

/** O modelo em branco do arquivo, para quem for preparar um. */
export function downloadUploadTemplate(
  kind: UploadKind,
  layout: PaymentLayout = 'parcelas'
): Promise<Blob> {
  const query = kind === 'pagamentos' ? `?formato=${layout}` : '';
  return apiFetchBlob(`${PATHS[kind].template}${query}`);
}

/** Recebimentos por mês, rastro por safra e cobertura do dado, de um veículo ou de todos. */
export async function getPaymentsSeries(vehicle: string | null): Promise<PaymentsSeries> {
  const query = vehicle ? `?veiculo=${encodeURIComponent(vehicle)}` : '';
  const body = await apiFetch<unknown>(`${BASE}/payments/series${query}`, {
    fallbackError: 'Não foi possível carregar os recebimentos.',
  });
  return paymentsSeriesSchema.parse(body);
}
