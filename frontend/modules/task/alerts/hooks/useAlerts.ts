'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import type { NotificationItem } from '@/shared/components/ui/NotificationBell';

import type { Alert } from '../schemas/alert.schemas';
import { getAlerts } from '../services/alert.service';
import {
  addRead,
  parseReadIds,
  pruneRead,
  READ_STORAGE_KEY,
  toNotifications,
} from '../utils/readAlerts';

/** De quanto em quanto tempo o sino confere se há alerta novo. */
const REFRESH_MS = 60_000;

const loadRead = (): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    return parseReadIds(window.localStorage.getItem(READ_STORAGE_KEY));
  } catch {
    return [];
  }
};

const saveRead = (ids: string[]) => {
  try {
    window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Sem armazenamento (janela privada, por exemplo): o "lido" só vale até recarregar.
  }
};

export interface AlertsState {
  items: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  /** Recarrega agora (ao abrir o sino). */
  refresh: () => void;
  /** Marca um alerta como lido (ao abri-lo). */
  markRead: (id: string) => void;
  markAllRead: () => void;
}

/**
 * Os alertas do sino: carrega ao entrar, a cada minuto, ao voltar para a aba e ao abrir o sino.
 * O que foi lido fica guardado no navegador; ao recarregar, o que já não é alerta sai do guardado.
 */
export function useAlerts(): AlertsState {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [read, setRead] = useState<string[]>(loadRead);
  const [status, setStatus] = useState<{ loading: boolean; error: string | null }>({
    loading: true,
    error: null,
  });

  const refresh = useCallback(() => {
    getAlerts().then(
      (next) => {
        setAlerts(next);
        setStatus({ loading: false, error: null });
        setRead((current) => {
          const kept = pruneRead(
            current,
            next.map((alert) => alert.id)
          );
          if (kept.length !== current.length) saveRead(kept);
          return kept.length === current.length ? current : kept;
        });
      },
      (error: unknown) => {
        setStatus({
          loading: false,
          error:
            error instanceof Error ? error.message : 'Não foi possível carregar as notificações.',
        });
      }
    );
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const mark = useCallback((ids: string[]) => {
    setRead((current) => {
      const next = addRead(current, ids);
      saveRead(next);
      return next;
    });
  }, []);

  const items = useMemo(() => toNotifications(alerts, read), [alerts, read]);
  const unreadCount = useMemo(() => items.filter((item) => !item.read).length, [items]);

  return {
    items,
    unreadCount,
    loading: status.loading,
    error: status.error,
    refresh,
    markRead: (id) => mark([id]),
    markAllRead: () => mark(alerts.map((alert) => alert.id)),
  };
}
