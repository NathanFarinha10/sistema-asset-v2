'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import { getOverview, runAssessment } from '../services/compliance.service';
import {
  parseBreachFilter,
  parseTab,
  runSummary,
  sealFor,
  summarize,
  TAB_LABELS,
  TABS,
  type Tab,
} from '../utils/compliance';

import { BasesPane } from './BasesPane';
import { BreachesPane } from './BreachesPane';
import { BreachPanel } from './BreachPanel';
import { RulesPane } from './RulesPane';
import { SettingsPane } from './SettingsPane';
import { SummaryCards } from './SummaryCards';

/** A chave (`overview#n`) leva a versão: escrever muda a versão e recarrega. */
const loadOverview = () => getOverview();

export interface ComplianceWorkspaceProps {
  title: string;
  question: string;
  /** Avaliar, cadastrar e encerrar regras, configurar e pedir exceção (`gerir_enquadramento`). */
  canWrite: boolean;
  /** A data de referência da faixa (`?data=`), enviada ao avaliar. */
  asOf: string | null;
}

/**
 * Operação › Controle › Enquadramento: quem está fora das regras (bases), os rompimentos
 * gravados, as regras cadastradas e a configuração de base e perfil por fundo.
 */
export function ComplianceWorkspace({ title, question, canWrite, asOf }: ComplianceWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = parseTab(params.get('aba'));
  const filter = parseBreachFilter(params.get('situacao'));
  const breachId = params.get('rompimento') ?? '';
  const baseId = params.get('base') ?? '';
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

  const summary = overview ? summarize(overview.linhas) : null;
  const metric = overview?.metricas.find((item) => item.id === 'regras_fora_do_limite');
  const seal = (metric ? sealFor(metric.selo) : null) ?? 'managerial';

  return (
    <section className="flex flex-col gap-6" aria-label="Enquadramento">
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
            onChange={(next) =>
              go({
                aba: next === 'bases' ? null : next,
                rompimento: null,
                ...(next === 'bases' ? {} : { base: null }),
                ...(next === 'rompimentos' ? {} : { situacao: null }),
              })
            }
            options={TABS.map((id) => ({
              id,
              label: TAB_LABELS[id],
              count: id === 'rompimentos' ? summary.openBreaches : null,
            }))}
          />

          {tab === 'bases' ? (
            <BasesPane overview={overview} seal={seal} selectedId={baseId} go={go} />
          ) : null}
          {tab === 'rompimentos' ? (
            <BreachesPane
              filter={filter}
              selectedId={breachId}
              version={version}
              seal={seal}
              go={go}
            />
          ) : null}
          {tab === 'regras' ? (
            <RulesPane
              overview={overview}
              canWrite={canWrite}
              version={version}
              onChanged={reload}
            />
          ) : null}
          {tab === 'configuracao' ? (
            <SettingsPane
              overview={overview}
              canWrite={canWrite}
              version={version}
              onChanged={reload}
            />
          ) : null}
        </>
      ) : null}

      {breachId ? (
        <BreachPanel
          key={breachId}
          id={breachId}
          canWrite={canWrite}
          seal={seal}
          onClose={() => go({ rompimento: null })}
          onChanged={reload}
        />
      ) : null}
    </section>
  );
}
