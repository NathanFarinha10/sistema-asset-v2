'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import { getOverview, runAssessment } from '../services/risk.service';
import {
  parseTab,
  runSummary,
  sealFor,
  summarize,
  TAB_LABELS,
  TABS,
  type Tab,
} from '../utils/risk';

import { FundsPane } from './FundsPane';
import { ScenariosPane } from './ScenariosPane';
import { StressPane } from './StressPane';
import { SummaryCards } from './SummaryCards';

/** A chave (`overview#n`) leva a versão: avaliar muda a versão e recarrega. */
const loadOverview = () => getOverview();

export interface RiskWorkspaceProps {
  title: string;
  question: string;
  /** Avaliar o risco e gerir os cenários de stress (`gerir_risco`). */
  canWrite: boolean;
  /** A data de referência da faixa (`?data=`), enviada ao avaliar. */
  asOf: string | null;
}

/**
 * Operação › Controle › Risco: quanto podemos perder, e onde? Fundos com o risco gravado, o
 * stress da casa por cenário e o cadastro dos cenários.
 */
export function RiskWorkspace({ title, question, canWrite, asOf }: RiskWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = parseTab(params.get('aba'));
  const fundId = params.get('fundo') ?? '';
  const scenarioParam = params.get('cenario');
  const [version, setVersion] = useState(0);
  const [run, setRun] = useState<{ busy: boolean; error: string | null; result: string | null }>({
    busy: false,
    error: null,
    result: null,
  });

  const remote = useRemote(`overview#${version}`, loadOverview);
  const overview = useLastReady(remote);

  const go = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(change)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const text = next.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };
  const reload = () => setVersion((v) => v + 1);

  const assess = async () => {
    setRun({ busy: true, error: null, result: null });
    try {
      const result = await runAssessment(asOf);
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

  const summary = overview ? summarize(overview) : null;
  const varMetric = overview?.metricas.find((item) => item.id === 'var_historico_95');
  const seal = (varMetric ? sealFor(varMetric.selo) : null) ?? 'managerial';

  return (
    <section className="flex flex-col gap-6" aria-label="Risco">
      <PageHeader
        title={title}
        question={question}
        actions={
          canWrite ? (
            <Button variant="primary" disabled={run.busy} onClick={() => void assess()}>
              {run.busy ? 'Avaliando…' : 'Avaliar agora'}
            </Button>
          ) : undefined
        }
      />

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

      {!overview && remote?.status === 'loading' ? <LoadingSkeleton variant="page" /> : null}
      {!overview && remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {overview && summary ? (
        <>
          <SummaryCards summary={summary} seal={seal} />

          <FilterChips<Tab>
            label="Mostrar"
            value={tab}
            onChange={(next) => go({ aba: next === 'fundos' ? null : next })}
            options={TABS.map((id) => ({ id, label: TAB_LABELS[id], count: null }))}
          />

          {tab === 'fundos' ? (
            <FundsPane
              overview={overview}
              seal={seal}
              selectedId={fundId}
              version={version}
              go={go}
            />
          ) : null}
          {tab === 'stress' ? (
            <StressPane overview={overview} scenarioParam={scenarioParam} go={go} />
          ) : null}
          {tab === 'cenarios' ? (
            <ScenariosPane
              categories={overview.categorias}
              canWrite={canWrite}
              version={version}
              onChanged={reload}
            />
          ) : null}
        </>
      ) : null}
    </section>
  );
}
