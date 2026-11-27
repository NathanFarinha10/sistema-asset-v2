import { apiFetch } from '@/shared/lib/api';

import { alertsResponseSchema, type Alert } from '../schemas/alert.schemas';

/** Os alertas de quem está logado (o que é dele ou foi criado por ele). */
export async function getAlerts(): Promise<Alert[]> {
  const body = await apiFetch<unknown>('/task/alerts', {
    fallbackError: 'Não foi possível carregar as notificações.',
  });
  return alertsResponseSchema.parse(body).alertas;
}
