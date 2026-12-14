'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import { getFund, runAssessment } from '../services/risk.service';
import { runSummary } from '../utils/risk';

import { FundDetail } from './FundDetail';

/** A chave (`<id>|<data>#<versão>`) leva a data e a versão: mudar a data ou avaliar recarrega. */
const loadFund = (key: string) => {
  const [head = ''] = key.split('#');
  const [fundId = '', asOf = ''] = head.split('|');
  return getFund(fundId, asOf || null);
};

export interface FundRiskPanelProps {
  fundId: string;
  /** A data de referência do contexto da URL (`?data=`): a avaliação mostrada e a gerada. Nulo = a última. */
  asOf: string | null;
  /** Avaliar o risco do fundo (`gerir_risco`). */
  canWrite: boolean;
  /** As sub-abas da página: o botão de avaliar fica na mesma linha delas. */
  subTabs: ReactNode;
}

/**
 * O risco de um fundo na página dele (Fundo › Risco › Indicadores): lê a avaliação gravada da
 * data de referência (a última, sem data) e, para quem gerencia o risco, avalia o fundo de novo.
 */
export function FundRiskPanel({ fundId, asOf, canWrite, subTabs }: FundRiskPanelProps) {
  const [version, setVersion] = useState(0);
  const [run, setRun] = useState<{ busy: boolean; error: string | null; result: string | null }>({
    busy: false,
    error: null,
    result: null,
  });
  const remote = useRemote(`${fundId}|${asOf ?? ''}#${version}`, loadFund);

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

  const fund = remote?.status === 'ready' ? remote.data : null;

  let content: ReactNode;
  if (remote?.status === 'error') {
    content = <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  } else if (!fund) {
    content = <LoadingSkeleton variant="table" rows={6} />;
  } else if (!fund.ultima_execucao) {
    content = (
      <EmptyState title="Sem avaliação de risco">
        {asOf
          ? `Ainda não há avaliação de risco deste fundo em ${formatDate(asOf)}.${canWrite ? ' Use Avaliar nesta data para gerá-la.' : ''}`
          : 'Ainda não há avaliação de risco deste fundo.'}
      </EmptyState>
    );
  } else {
    content = <FundDetail fund={fund} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {subTabs}
        {canWrite ? (
          <Button variant="primary" disabled={run.busy} onClick={() => void assess()}>
            {run.busy ? 'Avaliando…' : asOf ? 'Avaliar nesta data' : 'Avaliar agora'}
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
      {content}
    </div>
  );
}
