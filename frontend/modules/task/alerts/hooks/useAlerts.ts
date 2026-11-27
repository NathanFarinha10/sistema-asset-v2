'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import type { NotificationItem } from '@/shared/components/ui/NotificationBell';

import type { Alert } from '../schemas/alert.schemas';
import { getAlerts } from '../services/alert.service';
import {
  addRead,
  CLEARED_STORAGE_KEY,
  parseReadIds,
  pruneRead,
  READ_STORAGE_KEY,
  readIdsToClear,
  toNotifications,
} from '../utils/readAlerts';

/** De quanto em quanto tempo o sino confere se há alerta novo. */
const REFRESH_MS = 60_000;

const loadIds = (key: string): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    return parseReadIds(window.localStorage.getItem(key));
  } catch {
    return [];
  }
};

const saveIds = (key: string, ids: string[]) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Sem armazenamento (janela privada, por exemplo): vale só até recarregar.
  }
};

const loadRead = () => loadIds(READ_STORAGE_KEY);
const loadCleared = () => loadIds(CLEARED_STORAGE_KEY);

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
  /** Esconde da lista os alertas já lidos. */
  clearRead: () => void;
}

/**
 * Os alertas do sino: carrega ao entrar, a cada minuto, ao voltar para a aba e ao abrir o sino.
 * O que foi lido e o que foi limpo ficam guardados no navegador; ao recarregar, o que já não é
 * alerta sai do guardado.
 */
export function useAlerts(): AlertsState {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [read, setRead] = useState<string[]>(loadRead);
  const [cleared, setCleared] = useState<string[]>(loadCleared);
  const [status, setStatus] = useState<{ loading: boolean; error: string | null }>({
    loading: true,
    error: null,
  });

  const refresh = useCallback(() => {
    getAlerts().then(
      (next) => {
        setAlerts(next);
        setStatus({ loading: false, error: null });
        const currentIds = next.map((alert) => alert.id);
        const prune = (key: string) => (current: string[]) => {
          const kept = pruneRead(current, currentIds);
          if (kept.length === current.length) return current;
          saveIds(key, kept);
          return kept;
        };
        setRead(prune(READ_STORAGE_KEY));
        setCleared(prune(CLEARED_STORAGE_KEY));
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
      saveIds(READ_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const clearRead = useCallback(() => {
    const ids = readIdsToClear(alerts, read, cleared);
    if (ids.length === 0) return;
    setCleared((current) => {
      const next = addRead(current, ids);
      saveIds(CLEARED_STORAGE_KEY, next);
      return next;
    });
  }, [alerts, read, cleared]);

  const items = useMemo(() => toNotifications(alerts, read, cleared), [alerts, read, cleared]);
  const unreadCount = useMemo(() => items.filter((item) => !item.read).length, [items]);

  return {
    items,
    unreadCount,
    loading: status.loading,
    error: status.error,
    refresh,
    markRead: (id) => mark([id]),
    markAllRead: () => mark(alerts.map((alert) => alert.id)),
    clearRead,
  };
}
