'use client';

import { useState } from 'react';

import type { RemoteState } from '@/shared/lib/useRemote';

/**
 * Devolve o último dado pronto enquanto o recurso recarrega, para a tela não piscar nem
 * perder o que a pessoa está digitando. Antes do primeiro dado, devolve nulo.
 */
export function useLastReady<T>(state: RemoteState<T> | null): T | null {
  const [last, setLast] = useState<T | null>(null);
  const current = state?.status === 'ready' ? state.data : null;
  if (current !== null && current !== last) setLast(current);
  return current ?? last;
}
