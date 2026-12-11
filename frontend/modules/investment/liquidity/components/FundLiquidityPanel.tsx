'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import { getOverview, runAssessment } from '../services/liquidity.service';
import { redemptionQueueHref, runSummary, sealFor } from '../utils/liquidity';

import { FundDetail } from './FundDetail';
import { ProfilesPane } from './ProfilesPane';

const loadOverview = () => getOverview();

type Part = 'liquidez' | 'perfis';

const PART_OPTIONS: { id: Part; label: string }[] = [
  { id: 'liquidez', label: 'Liquidez' },
  { id: 'perfis', label: 'Perfis das cotas' },
];

export interface FundLiquidityPanelProps {
  fundId: string;
  /** A data de referência do contexto da URL (`?data=`), usada ao avaliar. Nulo = hoje. */
  asOf: string | null;
  /** Avaliar, definir a política de caixa e informar perfil (`gerir_liquidez`). */
  canWrite: boolean;
}

/**
 * A liquidez de um fundo na página dele (Fundo › Risco › Liquidez): a última execução gravada,
 * a política de caixa e o perfil de liquidez das cotas que o fundo detém. A fila de resgates
 * está no Passivo.
 */
export function FundLiquidityPanel({ fundId, asOf, canWrite }: FundLiquidityPanelProps) {
  const [version, setVersion] = useState(0);
  const [part, setPart] = useState<Part>('liquidez');
  const [run, setRun] = useState<{ busy: boolean; error: string | null; result: string | null }>({
    busy: false,
    error: null,
    result: null,
  });
  const remote = useRemote(`overview#${version}`, loadOverview);
  const overview = useLastReady(remote);

  const reload = () => setVersion((v) => v + 1);
  const assess = async () => {
    setRun({ busy: true, error: null, result: null });
    try {
      const result = await runAssessment(asOf, fundId);
      setRun({ busy: false, error: null, result: runSummary(result) });
      reload();
    } catch (error) {
      setRun({
        busy: false,
        result: null,
        error: error instanceof Error ? error.message : 'A avaliação não rodou.',
      });
    }
  };

  if (!overview && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!overview) return <LoadingSkeleton variant="table" rows={6} />;

  const row = overview.fundos.find((item) => item.fundo_id === fundId);
  const cashMetric = overview.metricas.find((item) => item.id === 'caixa_de_hoje');
  const seal = (cashMetric ? sealFor(cashMetric.selo) : null) ?? 'managerial';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips<Part> label="Mostrar" value={part} onChange={setPart} options={PART_OPTIONS} />
        {canWrite ? (
          <Button variant="primary" disabled={run.busy} onClick={() => void assess()}>
            {run.busy ? 'Avaliando…' : 'Avaliar agora'}
          </Button>
        ) : null}
      </div>
      {run.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {run.error}
        </p>
      ) : null}
      {run.result ? (
        <p role="status" className="tnum text-body-md text-success">
          {run.result}
        </p>
      ) : null}

      {part === 'liquidez' ? (
        row?.ultima_execucao ? (
          <FundDetail
            fundId={fundId}
            canWrite={canWrite}
            version={version}
            horizon={overview.horizonte_dias}
            tickDays={overview.degraus}
            seal={seal}
            onChanged={reload}
          />
        ) : (
          <EmptyState title="Sem avaliação de liquidez">
            Ainda não há avaliação de liquidez deste fundo.
          </EmptyState>
        )
      ) : null}
      {part === 'perfis' ? (
        row ? (
          <ProfilesPane
            fundName={row.fundo}
            canWrite={canWrite}
            version={version}
            onChanged={reload}
          />
        ) : (
          <EmptyState title="Fundo fora da avaliação">
            Este fundo não está na lista de liquidez.
          </EmptyState>
        )
      ) : null}

      <p className="text-caption text-ink-mute">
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
