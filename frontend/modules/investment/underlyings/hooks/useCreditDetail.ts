'use client';

import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '@/shared/lib/api';
import type { RemoteState } from '@/shared/lib/useRemote';

import type { CreditDetail } from '../schemas/credit.schemas';
import { getCredit } from '../services/credit.service';

/**
 * A ficha de uma CCI com recarga: depois de uma escrita do analista a tela chama `reload` e passa
 * a mostrar o que o motor reexecutou, sem piscar o esqueleto (a ficha anterior fica na tela até a
 * nova chegar). Uma resposta atrasada de outra CCI é ignorada.
 */
export function useCreditDetail(id: string): {
  state: RemoteState<CreditDetail>;
  reload: () => void;
} {
  const [loaded, setLoaded] = useState<{ id: string; value: RemoteState<CreditDetail> } | null>(
    null
  );
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    getCredit(id, new URLSearchParams()).then(
      (data) => {
        if (active) setLoaded({ id, value: { status: 'ready', data } });
      },
      (error: unknown) => {
        if (!active) return;
        setLoaded({
          id,
          value: {
            status: 'error',
            message: error instanceof Error ? error.message : 'Não foi possível carregar a CCI.',
            code: error instanceof ApiError ? error.code : undefined,
          },
        });
      }
    );
    return () => {
      active = false;
    };
  }, [id, version]);

  const reload = useCallback(() => setVersion((current) => current + 1), []);
  const state: RemoteState<CreditDetail> = loaded?.id === id ? loaded.value : { status: 'loading' };
  return { state, reload };
}
