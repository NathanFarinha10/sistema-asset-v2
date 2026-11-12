'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { FilterChips } from '@/shared/components/ui/FilterChips';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import { getOverview } from '../services/reconciliation.service';
import { parseIsoDate, parseSituation, parseView, type View } from '../utils/reconciliation';

import { BreakPanel } from './BreakPanel';
import { BreaksView } from './BreaksView';
import { ClassesView } from './ClassesView';
import { InvestigationView } from './InvestigationView';

/** A chave (`overview#n`) leva a versão: escrever muda a versão e recarrega. */
const loadOverview = () => getOverview();

export interface ReconciliationWorkspaceProps {
  /** Rodar a reconciliação, apontar causa, registrar chamado e pedir justificativa. */
  canWrite: boolean;
}

/**
 * Operação › Backoffice › Reconciliação: onde o livro da gestora e a carteira do administrador
 * não batem (quebras), onde a reconciliação roda (classes) e como achar a causa (investigação).
 */
export function ReconciliationWorkspace({ canWrite }: ReconciliationWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const view = parseView(params.get('visao'));
  const situation = parseSituation(params.get('situacao'));
  const classId = params.get('classe') ?? '';
  const date = parseIsoDate(params.get('carteira'));
  const breakId = params.get('quebra') ?? '';
  const [version, setVersion] = useState(0);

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

  const openCount = overview ? overview.classes.reduce((sum, row) => sum + row.abertas, 0) : null;

  return (
    <section className="flex flex-col gap-4" aria-label="Reconciliação">
      <FilterChips<View>
        label="Mostrar"
        value={view}
        onChange={(next) =>
          go({
            visao: next === 'quebras' ? null : next,
            quebra: null,
            ...(next === 'investigacao' ? {} : { classe: null, carteira: null }),
          })
        }
        options={[
          { id: 'quebras', label: 'Quebras', count: openCount },
          { id: 'classes', label: 'Classes', count: null },
          { id: 'investigacao', label: 'Investigação', count: null },
        ]}
      />

      {!overview && remote?.status === 'loading' ? (
        <LoadingSkeleton variant="table" rows={8} />
      ) : null}
      {!overview && remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {overview && view === 'quebras' ? (
        <BreaksView
          classes={overview.classes}
          situation={situation}
          classId={classId}
          selectedId={breakId}
          version={version}
          go={go}
        />
      ) : null}
      {overview && view === 'classes' ? (
        <ClassesView overview={overview} canWrite={canWrite} onChanged={reload} />
      ) : null}
      {overview && view === 'investigacao' ? (
        <InvestigationView
          classes={overview.classes}
          metrics={overview.metricas}
          classId={classId}
          date={date}
          go={go}
        />
      ) : null}

      {overview && breakId ? (
        <BreakPanel
          key={breakId}
          id={breakId}
          causes={overview.causas}
          canWrite={canWrite}
          onClose={() => go({ quebra: null })}
          onChanged={reload}
        />
      ) : null}
    </section>
  );
}
