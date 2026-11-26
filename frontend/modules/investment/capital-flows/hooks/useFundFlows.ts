'use client';

import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '@/shared/lib/api';
import type { RemoteState } from '@/shared/lib/useRemote';

import type { FundFlows } from '../schemas/capitalFlows.schemas';
import { getFundFlows } from '../services/capitalFlows.service';

/**
 * Os lançamentos de captação de um fundo, com recarga: depois de lançar ou anular, a tela chama
 * `reload` e mostra o novo estado sem piscar o esqueleto (a lista anterior fica até a nova chegar).
 */
export function useFundFlows(fundId: string): {
  state: RemoteState<FundFlows>;
  reload: () => void;
} {
  const [loaded, setLoaded] = useState<{ id: string; value: RemoteState<FundFlows> } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    getFundFlows(fundId).then(
      (data) => {
        if (active) setLoaded({ id: fundId, value: { status: 'ready', data } });
      },
      (error: unknown) => {
        if (!active) return;
        setLoaded({
          id: fundId,
          value: {
            status: 'error',
            message:
              error instanceof Error ? error.message : 'Não foi possível carregar a captação.',
            code: error instanceof ApiError ? error.code : undefined,
          },
        });
      }
    );
    return () => {
      active = false;
    };
  }, [fundId, version]);

  const reload = useCallback(() => setVersion((current) => current + 1), []);
  const state: RemoteState<FundFlows> =
    loaded?.id === fundId ? loaded.value : { status: 'loading' };
  return { state, reload };
}
