'use client';

import Link from 'next/link';

import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { getOverview } from '../services/risk.service';
import { sealFor } from '../utils/risk';

import { FundDetail } from './FundDetail';

const CONTROL_ROUTE = '/operacao/controle/risco';

const loadOverview = () => getOverview();

export interface FundRiskPanelProps {
  fundId: string;
}

/**
 * O risco de um fundo na página dele (Fundo › Risco › Indicadores): lê a última execução
 * gravada, a mesma de Operação › Controle › Risco. Avaliar continua lá.
 */
export function FundRiskPanel({ fundId }: FundRiskPanelProps) {
  const remote = useRemote('overview', loadOverview);

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return <LoadingSkeleton variant="table" rows={6} />;

  const overview = remote.data;
  const row = overview.fundos.find((item) => item.fundo_id === fundId);
  const controlHref = `${CONTROL_ROUTE}?fundo=${encodeURIComponent(fundId)}`;

  if (!row?.ultima_execucao) {
    return (
      <EmptyState
        title="Sem avaliação de risco"
        action={
          <Link
            href={CONTROL_ROUTE}
            className="text-body-md text-primary underline-offset-2 hover:underline"
          >
            Abrir Operação › Controle › Risco
          </Link>
        }
      >
        Ainda não há avaliação de risco deste fundo. Avalie em Operação › Controle › Risco.
      </EmptyState>
    );
  }

  const varMetric = overview.metricas.find((item) => item.id === 'var_historico_95');
  const seal = (varMetric ? sealFor(varMetric.selo) : null) ?? 'managerial';

  return (
    <div className="flex flex-col gap-4">
      <FundDetail
        fundId={fundId}
        version={0}
        seal={seal}
        windowDays={overview.janela_dias_uteis}
        maxGapDays={overview.lacuna_maxima_dias_uteis}
        minObservations={overview.minimo_de_observacoes}
      />
      <p className="text-caption text-ink-mute">
        <Link href={controlHref} className="text-primary underline-offset-2 hover:underline">
          Ver em Operação › Controle › Risco
        </Link>
      </p>
    </div>
  );
}
