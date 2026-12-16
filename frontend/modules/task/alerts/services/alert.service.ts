import { apiFetch } from '@/shared/lib/api';

import { alertsResponseSchema, type Alert } from '../schemas/alert.schemas';

/** O que a pessoa faz com o lembrete do sino: ler, dispensar (não volta) ou adiar (volta no próximo dia útil). */
export type ReminderAction = 'ler' | 'dispensar' | 'adiar';

export async function actOnReminder(reminderId: string, acao: ReminderAction): Promise<void> {
  await apiFetch<unknown>(`/task/alerts/reminders/${reminderId}`, {
    method: 'POST',
    body: JSON.stringify({ acao }),
    fallbackError: 'Não foi possível atualizar o lembrete.',
  });
}

/** Os alertas de quem está logado (o que é dele ou foi criado por ele). */
export async function getAlerts(): Promise<Alert[]> {
  const body = await apiFetch<unknown>('/task/alerts', {
    fallbackError: 'Não foi possível carregar as notificações.',
  });
  return alertsResponseSchema.parse(body).alertas;
}
