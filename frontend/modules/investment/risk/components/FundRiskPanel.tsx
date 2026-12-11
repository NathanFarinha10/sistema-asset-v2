'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { getOverview, runAssessment } from '../services/risk.service';
import { runSummary, sealFor } from '../utils/risk';

import { FundDetail } from './FundDetail';

/** A chave (`overview#n`) leva a versão: avaliar muda a versão e recarrega. */
const loadOverview = () => getOverview();

export interface FundRiskPanelProps {
  fundId: string;
  /** A data de referência do contexto da URL (`?data=`), usada ao avaliar. Nulo = hoje. */
  asOf: string | null;
  /** Avaliar o risco do fundo (`gerir_risco`). */
  canWrite: boolean;
}

/**
 * O risco de um fundo na página dele (Fundo › Risco › Indicadores): lê a última execução
 * gravada e, para quem gerencia o risco, avalia o fundo de novo.
 */
export function FundRiskPanel({ fundId, asOf, canWrite }: FundRiskPanelProps) {
  const [version, setVersion] = useState(0);
  const [run, setRun] = useState<{ busy: boolean; error: string | null; result: string | null }>({
    busy: false,
    error: null,
    result: null,
  });
  const remote = useRemote(`overview#${version}`, loadOverview);

  const assess = async () => {
    setRun({ busy: true, error: null, result: null });
    try {
      const result = await runAssessment(asOf, fundId);
      setRun({ busy: false, error: null, result: runSummary(result) });
      setVersion((v) => v + 1);
    } catch (error) {
      setRun({
        busy: false,
        result: null,
        error: error instanceof Error ? error.message : 'A avaliação não rodou.',
      });
    }
  };

  const button = canWrite ? (
    <Button variant="primary" disabled={run.busy} onClick={() => void assess()}>
      {run.busy ? 'Avaliando…' : 'Avaliar agora'}
    </Button>
  ) : null;
  const feedback = (
    <>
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
    </>
  );

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return <LoadingSkeleton variant="table" rows={6} />;

  const overview = remote.data;
  const row = overview.fundos.find((item) => item.fundo_id === fundId);

  if (!row?.ultima_execucao) {
    return (
      <div className="flex flex-col gap-4">
        <EmptyState title="Sem avaliação de risco" action={button ?? undefined}>
          Ainda não há avaliação de risco deste fundo.
        </EmptyState>
        {feedback}
      </div>
    );
  }

  const varMetric = overview.metricas.find((item) => item.id === 'var_historico_95');
  const seal = (varMetric ? sealFor(varMetric.selo) : null) ?? 'managerial';

  return (
    <div className="flex flex-col gap-4">
      {button || run.error || run.result ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>{feedback}</div>
          {button}
        </div>
      ) : null}
      <FundDetail
        fundId={fundId}
        version={version}
        seal={seal}
        windowDays={overview.janela_dias_uteis}
        maxGapDays={overview.lacuna_maxima_dias_uteis}
        minObservations={overview.minimo_de_observacoes}
      />
    </div>
  );
}
