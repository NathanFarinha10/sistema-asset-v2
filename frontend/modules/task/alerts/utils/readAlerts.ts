import type { NotificationItem } from '@/shared/components/ui/NotificationBell';

import { readIdsSchema, type Alert } from '../schemas/alert.schemas';

/**
 * O "lido" de cada alerta. É conveniência de cada navegador (não vai ao servidor): o alerta em
 * si é calculado na hora e some quando a pendência se resolve. O id do alerta muda quando o
 * estado muda (de "vence hoje" para "atrasada"), então o que mudou volta a ser novo.
 *
 * "Limpar lidas" esconde da lista os alertas já lidos (guardados à parte, em `CLEARED_STORAGE_KEY`);
 * o alerta limpo que mudar de estado, por ter outro id, volta a aparecer como novo.
 */

export const READ_STORAGE_KEY = 'highpar.alertas.lidos';
export const CLEARED_STORAGE_KEY = 'highpar.alertas.limpos';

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
  lembrete: 'Lembrete',
};

/** O que se pode fazer com o lembrete direto no sino (as ações de `NotificationItem`). */
export const REMINDER_ACTIONS = [
  { id: 'adiar', label: 'Lembrar amanhã' },
  { id: 'dispensar', label: 'Dispensar' },
] as const;

/** Os ids dos alertas lidos que ainda estão na lista: o que "Limpar lidas" vai esconder. */
export function readIdsToClear(
  alerts: readonly Alert[],
  read: readonly string[],
  cleared: readonly string[] = []
): string[] {
  const seen = new Set(read);
  const hidden = new Set(cleared);
  return alerts.filter((a) => seen.has(a.id) && !hidden.has(a.id)).map((a) => a.id);
}

/**
 * Os alertas como a lista do sino, com o lido de cada um. Os já limpos não entram na lista nem na
 * contagem; se o estado do alerta mudou (outro id), ele volta como novo.
 */
export function toNotifications(
  alerts: readonly Alert[],
  read: readonly string[],
  cleared: readonly string[] = []
): NotificationItem[] {
  const seen = new Set(read);
  const hidden = new Set(cleared);
  return alerts
    .filter((alert) => !hidden.has(alert.id))
    .map((alert) => ({
      id: alert.id,
      kind: KIND_LABELS[alert.tipo],
      title: alert.titulo,
      detail: alert.detalhe,
      href: alert.link,
      severity: alert.gravidade,
      read: seen.has(alert.id) || alert.lido === true,
      ...(alert.lembrete ? { actions: [...REMINDER_ACTIONS] } : {}),
    }));
}
