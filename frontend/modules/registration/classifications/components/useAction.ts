'use client';

import { useState } from 'react';

/** Roda uma gravação, avisa quando termina e guarda o erro em português, se houver. */
export function useAction(onDone: () => void) {
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const run = async (work: () => Promise<unknown>) => {
    setState({ busy: true, error: null });
    try {
      await work();
      setState({ busy: false, error: null });
      onDone();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A alteração falhou.',
      });
    }
  };
  return { ...state, run };
}
