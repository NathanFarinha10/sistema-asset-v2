import { apiFetch } from '@/shared/lib/api';

import {
  fundDetailResponseSchema,
  fundListResponseSchema,
  type FundDetail,
  type FundListResponse,
} from '../schemas/fund.schemas';

export async function listFunds(query: URLSearchParams): Promise<FundListResponse> {
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const body = await apiFetch<unknown>(`/registration/funds${suffix}`, {
    fallbackError: 'Não foi possível carregar os fundos.',
  });
  return fundListResponseSchema.parse(body);
}

export async function getFund(id: string, context: URLSearchParams): Promise<FundDetail> {
  const suffix = context.toString() ? `?${context.toString()}` : '';
  const body = await apiFetch<unknown>(`/registration/funds/${id}${suffix}`, {
    fallbackError: 'Não foi possível carregar o fundo.',
  });
  return fundDetailResponseSchema.parse(body).fundo;
}
