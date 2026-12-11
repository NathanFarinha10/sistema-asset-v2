import { apiFetch } from '@/shared/lib/api';

import { fundFlowsSchema, type FundFlows } from '../schemas/capitalFlows.schemas';

const BASE = '/investment/capital-flows';

/** O fundo, o que ele aceita lançar (pelo condomínio) e os lançamentos de captação. */
export async function getFundFlows(fundId: string): Promise<FundFlows> {
  const body = await apiFetch<unknown>(`${BASE}/funds/${fundId}`, {
    fallbackError: 'Não foi possível carregar a captação do fundo.',
  });
  return fundFlowsSchema.parse(body);
}

export interface FlowInput {
  classe_id: string;
  tipo: 'aporte' | 'resgate';
  data_liquidacao: string;
  data_solicitacao?: string | null;
  valor: number;
  cotas?: number | null;
  oferta?: string | null;
  nota?: string | null;
}

export async function registerFlow(fundId: string, input: FlowInput): Promise<void> {
  await apiFetch<unknown>(`${BASE}/funds/${fundId}/flows`, {
    method: 'POST',
    body: JSON.stringify(input),
    fallbackError: 'Não foi possível registrar o lançamento.',
  });
}

export async function annulFlow(id: string, motivo: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/flows/${id}/annul`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível anular o lançamento.',
  });
}
