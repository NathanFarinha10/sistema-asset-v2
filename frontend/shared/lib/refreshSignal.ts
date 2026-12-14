'use client';

import { useSyncExternalStore } from 'react';

/**
 * Um aviso de "os dados mudaram" entre componentes que não se enxergam (quem grava e quem lista).
 * Quem grava chama `notify()`; quem lista soma `useVersion()` à chave da leitura e recarrega.
 */
export function createRefreshSignal() {
  let version = 0;
  const listeners = new Set<() => void>();
  return {
    notify() {
      version += 1;
      listeners.forEach((listener) => listener());
    },
    useVersion(): number {
      return useSyncExternalStore(
        (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        () => version,
        () => 0
      );
    },
  };
}
