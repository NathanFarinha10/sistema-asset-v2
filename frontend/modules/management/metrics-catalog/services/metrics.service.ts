import { apiFetch } from '@/shared/lib/api';

import { metricsResponseSchema, type Metric } from '../schemas/metrics.schemas';

export async function listMetrics(): Promise<Metric[]> {
  const body = await apiFetch<unknown>('/management/metrics', {
    fallbackError: 'Não foi possível carregar o catálogo de métricas.',
  });
  return metricsResponseSchema.parse(body).metricas;
}
