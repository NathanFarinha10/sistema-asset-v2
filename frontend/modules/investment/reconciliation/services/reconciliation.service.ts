import { apiFetch } from '@/shared/lib/api';

import {
  breakDetailResponseSchema,
  breaksResponseSchema,
  fileCheckResultSchema,
  investigationResponseSchema,
  justifyResponseSchema,
  overviewResponseSchema,
  runResultSchema,
  type BreakDetail,
  type FileCheckResult,
  type Investigation,
  type ReconciliationBreak,
  type ReconciliationOverview,
  type RunResult,
} from '../schemas/reconciliation.schemas';

const BASE = '/investment/reconciliation';

const post = (path: string, body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    fallbackError,
  });

export async function getOverview(): Promise<ReconciliationOverview> {
  const body = await apiFetch<unknown>(`${BASE}/overview`, {
    fallbackError: 'Não foi possível carregar a reconciliação.',
  });
  return overviewResponseSchema.parse(body).reconciliacao;
}

export async function listBreaks(query: URLSearchParams): Promise<ReconciliationBreak[]> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`${BASE}/breaks${suffix}`, {
    fallbackError: 'Não foi possível carregar as quebras.',
  });
  return breaksResponseSchema.parse(body).quebras;
}

export async function getBreak(id: string): Promise<BreakDetail> {
  const body = await apiFetch<unknown>(`${BASE}/breaks/${encodeURIComponent(id)}`, {
    fallbackError: 'Não foi possível carregar a quebra.',
  });
  return breakDetailResponseSchema.parse(body).quebra;
}

export async function getInvestigation(query: URLSearchParams): Promise<Investigation> {
  const body = await apiFetch<unknown>(`${BASE}/investigation?${query.toString()}`, {
    fallbackError: 'Não foi possível carregar a investigação.',
  });
  return investigationResponseSchema.parse(body).investigacao;
}

export async function runReconciliation(input: {
  classId: string;
  date: string;
}): Promise<RunResult> {
  const body = await post(
    '/runs',
    { classe_id: input.classId, data: input.date },
    'A reconciliação não rodou.'
  );
  return runResultSchema.parse(body);
}

export async function checkFiles(): Promise<FileCheckResult> {
  const body = await post('/file-checks', {}, 'A conferência dos arquivos não rodou.');
  return fileCheckResultSchema.parse(body);
}

export async function setCause(
  id: string,
  input: { causa: string; observacao?: string }
): Promise<void> {
  await post(`/breaks/${encodeURIComponent(id)}/cause`, input, 'A causa não foi registrada.');
}

export async function registerTicket(
  id: string,
  input: { referencia?: string; texto: string }
): Promise<void> {
  await post(`/breaks/${encodeURIComponent(id)}/ticket`, input, 'O chamado não foi registrado.');
}

export async function requestJustification(
  id: string,
  input: { causa: string; motivo: string }
): Promise<string> {
  const body = await post(
    `/breaks/${encodeURIComponent(id)}/justify`,
    input,
    'O pedido de justificativa não foi enviado.'
  );
  return justifyResponseSchema.parse(body).pedido_id;
}
