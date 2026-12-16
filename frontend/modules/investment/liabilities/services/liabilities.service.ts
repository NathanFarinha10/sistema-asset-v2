import { apiFetch } from '@/shared/lib/api';

import {
  classDetailResponseSchema,
  createdResponseSchema,
  overviewResponseSchema,
  type ClassDetailData,
  type LiabilitiesOverview,
  type MovementBody,
} from '../schemas/liabilities.schemas';

const BASE = '/investment/liabilities';

const withDate = (path: string, asOf: string | null) =>
  asOf ? `${path}?${new URLSearchParams({ data: asOf }).toString()}` : path;

export async function getOverview(asOf: string | null): Promise<LiabilitiesOverview> {
  const body = await apiFetch<unknown>(withDate(`${BASE}/overview`, asOf), {
    fallbackError: 'Não foi possível carregar o passivo.',
  });
  return overviewResponseSchema.parse(body).passivo;
}

export async function getClassDetail(id: string, asOf: string | null): Promise<ClassDetailData> {
  const path = withDate(`${BASE}/classes/${encodeURIComponent(id)}`, asOf);
  const body = await apiFetch<unknown>(path, {
    fallbackError: 'Não foi possível carregar a subclasse.',
  });
  return classDetailResponseSchema.parse(body).classe;
}

export async function createMovement(input: MovementBody): Promise<string> {
  const body = await apiFetch<unknown>(`${BASE}/movements`, {
    method: 'POST',
    body: JSON.stringify(input),
    fallbackError: 'A movimentação não foi lançada.',
  });
  return createdResponseSchema.parse(body).id;
}

export async function annulMovement(id: string, reason: string): Promise<void> {
  await apiFetch<unknown>(`${BASE}/movements/${encodeURIComponent(id)}/annul`, {
    method: 'POST',
    body: JSON.stringify({ motivo: reason }),
    fallbackError: 'A movimentação não foi anulada.',
  });
}
