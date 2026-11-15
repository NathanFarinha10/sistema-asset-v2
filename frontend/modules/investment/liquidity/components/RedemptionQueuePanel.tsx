'use client';

import { useState } from 'react';

import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import { getOverview } from '../services/liquidity.service';
import type { SituationFilter } from '../utils/liquidity';

import { RedemptionsPane } from './RedemptionsPane';

/** A chave (`overview#n`) leva a versão: escrever muda a versão e recarrega. */
const loadOverview = () => getOverview();

export interface RedemptionQueuePanelProps {
  /** Lançar, liquidar e cancelar resgates (`gerir_liquidez`). */
  canWrite: boolean;
  /** O fundo escolhido, guardado na URL pela página; vazio ou nulo = nenhum. */
  fundId: string | null;
  /** Avisa a página quando o fundo escolhido muda. */
  onFundChange: (fundId: string | null) => void;
}

/**
 * A fila de resgates programados, por fundo. Mora na Liquidez (a API é `/investment/liquidity`)
 * e é exibida em Operação › Backoffice › Passivo.
 */
export function RedemptionQueuePanel({
  canWrite,
  fundId,
  onFundChange,
}: RedemptionQueuePanelProps) {
  const [version, setVersion] = useState(0);
  const [filter, setFilter] = useState<SituationFilter>('previsto');

  const remote = useRemote(`overview#${version}`, loadOverview);
  const overview = useLastReady(remote);

  const go = (change: Record<string, string | null>) => {
    if ('fundo' in change) onFundChange(change.fundo ?? null);
    if ('situacao' in change) setFilter((change.situacao as SituationFilter | null) ?? 'previsto');
  };

  if (!overview && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!overview) return <LoadingSkeleton variant="table" rows={6} />;

  return (
    <RedemptionsPane
      overview={overview}
      fundId={fundId ?? ''}
      filter={filter}
      canWrite={canWrite}
      version={version}
      go={go}
      onChanged={() => setVersion((v) => v + 1)}
    />
  );
}
