'use client';

import { useEffect, useState } from 'react';

import { ApiError } from '@/shared/lib/api';

export type RemoteState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string; code?: string }
  | { status: 'ready'; data: T };

/**
 * Carrega um recurso da API quando a chave muda, e ignora a resposta atrasada de uma chave
 * antiga. `key` nulo = nada a carregar.
 *
 * `loader` recebe a própria chave e precisa ser estável (declarado fora do componente):
 * tudo o que define o recurso cabe na chave.
 */
export function useRemote<T>(
  key: string | null,
  loader: (key: string) => Promise<T>
): RemoteState<T> | null {
  const [state, setState] = useState<{ key: string; value: RemoteState<T> } | null>(null);

  useEffect(() => {
    if (key === null) return;
    let active = true;
    loader(key).then(
      (data) => {
        if (active) setState({ key, value: { status: 'ready', data } });
      },
      (error: unknown) => {
        if (!active) return;
        const message =
          error instanceof Error ? error.message : 'Não foi possível carregar os dados.';
        const code = error instanceof ApiError ? error.code : undefined;
        setState({ key, value: { status: 'error', message, code } });
      }
    );
    return () => {
      active = false;
    };
  }, [key, loader]);

  if (key === null) return null;
  return state?.key === key ? state.value : { status: 'loading' };
}
