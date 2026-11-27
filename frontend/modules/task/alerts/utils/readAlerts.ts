import type { NotificationItem } from '@/shared/components/ui/NotificationBell';

import { readIdsSchema, type Alert } from '../schemas/alert.schemas';

/**
 * O "lido" de cada alerta. É conveniência de cada navegador (não vai ao servidor): o alerta em
 * si é calculado na hora e some quando a pendência se resolve. O id do alerta muda quando o
 * estado muda (de "vence hoje" para "atrasada"), então o que mudou volta a ser novo.
 */

export const READ_STORAGE_KEY = 'highpar.alertas.lidos';

/** Lê o que está guardado; texto ausente ou fora do formato vira lista vazia. */
export function parseReadIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = readIdsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** Só guarda o que ainda é alerta: o que se resolveu sai, e a lista não cresce para sempre. */
export function pruneRead(read: readonly string[], currentIds: readonly string[]): string[] {
  const current = new Set(currentIds);
  return read.filter((id) => current.has(id));
}

export function addRead(read: readonly string[], ids: readonly string[]): string[] {
  return [...new Set([...read, ...ids])];
}

const KIND_LABELS: Record<Alert['tipo'], string> = {
  tarefa: 'Tarefa',
  evento: 'Evento',
  aprovacao: 'Aprovação',
};

/** Os alertas como a lista do sino, com o lido de cada um. */
export function toNotifications(
  alerts: readonly Alert[],
  read: readonly string[]
): NotificationItem[] {
  const seen = new Set(read);
  return alerts.map((alert) => ({
    id: alert.id,
    kind: KIND_LABELS[alert.tipo],
    title: alert.titulo,
    detail: alert.detalhe,
    href: alert.link,
    severity: alert.gravidade,
    read: seen.has(alert.id),
  }));
}
