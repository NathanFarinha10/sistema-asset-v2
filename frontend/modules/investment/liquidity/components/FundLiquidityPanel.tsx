'use client';

import Link from 'next/link';
import { useState } from 'react';

import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { getOverview } from '../services/liquidity.service';
import { redemptionQueueHref, sealFor } from '../utils/liquidity';

import { FundDetail } from './FundDetail';

const CONTROL_ROUTE = '/operacao/controle/liquidez';

const loadOverview = () => getOverview();

export interface FundLiquidityPanelProps {
  fundId: string;
  /** Definir a política de caixa do fundo (`gerir_liquidez`). */
  canWrite: boolean;
}

/**
 * A liquidez de um fundo na página dele (Fundo › Risco › Liquidez): a última execução
 * gravada e a política de caixa. Avaliar continua em Controle; a fila de resgates está no Passivo.
 */
export function FundLiquidityPanel({ fundId, canWrite }: FundLiquidityPanelProps) {
  const [version, setVersion] = useState(0);
  const remote = useRemote('overview', loadOverview);

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return <LoadingSkeleton variant="table" rows={6} />;

  const overview = remote.data;
  const row = overview.fundos.find((item) => item.fundo_id === fundId);
  const query = `fundo=${encodeURIComponent(fundId)}`;

  if (!row?.ultima_execucao) {
    return (
      <EmptyState
        title="Sem avaliação de liquidez"
        action={
          <Link
            href={CONTROL_ROUTE}
            className="text-body-md text-primary underline-offset-2 hover:underline"
          >
            Abrir Operação › Controle › Liquidez
          </Link>
        }
      >
        Ainda não há avaliação de liquidez deste fundo. Avalie em Operação › Controle › Liquidez.
      </EmptyState>
    );
  }

  const cashMetric = overview.metricas.find((item) => item.id === 'caixa_de_hoje');
  const seal = (cashMetric ? sealFor(cashMetric.selo) : null) ?? 'managerial';

  return (
    <div className="flex flex-col gap-4">
      <FundDetail
        fundId={fundId}
        canWrite={canWrite}
        version={version}
        horizon={overview.horizonte_dias}
        tickDays={overview.degraus}
        seal={seal}
        onChanged={() => setVersion((v) => v + 1)}
      />
      <p className="flex flex-wrap gap-4 text-caption text-ink-mute">
        <Link
          href={`${CONTROL_ROUTE}?${query}`}
          className="text-primary underline-offset-2 hover:underline"
        >
          Ver em Operação › Controle › Liquidez
        </Link>
        <Link
          href={redemptionQueueHref(fundId)}
          className="text-primary underline-offset-2 hover:underline"
        >
          Ver a fila de resgates
        </Link>
      </p>
    </div>
  );
}
