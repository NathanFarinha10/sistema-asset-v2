'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FilterChips } from '@/shared/components/ui/FilterChips';

import type { WindowId } from '../schemas/performance.schemas';
import {
  DEFAULT_WINDOW,
  VIEWS,
  VIEW_LABELS,
  hrefWith,
  parseView,
  parseWindow,
  type View,
} from '../utils/performance';

import { BenchmarkModal } from './BenchmarkModal';
import { BenchmarksPane } from './BenchmarksPane';
import { ClassDetail } from './ClassDetail';
import { RankingPane } from './RankingPane';

export interface PerformanceWorkspaceProps {
  /** Cadastrar e encerrar benchmark. */
  canEdit: boolean;
  /** A data da faixa da seção (`?data=`): tudo é calculado até ela. Nulo = hoje. */
  asOf: string | null;
}

/**
 * Operação › Controle › Performance. A data vem da faixa da seção; a tela só acrescenta
 * `visao`, `janela` e `classe`, e preserva o que a faixa já pôs na URL.
 */
export function PerformanceWorkspace({ canEdit, asOf }: PerformanceWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const view = parseView(params.get('visao'));
  const windowId = parseWindow(params.get('janela'));
  const classId = params.get('classe') ?? '';
  const [version, setVersion] = useState(0);
  const [modalClass, setModalClass] = useState<string | null>(null);

  const search = params.toString();
  const go = (change: Record<string, string | null>) =>
    router.replace(hrefWith(pathname, search, change), { scroll: false });
  const reload = () => setVersion((v) => v + 1);

  return (
    <section className="flex flex-col gap-4" aria-label="Performance">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips<View>
          label="Visão"
          value={view}
          onChange={(next) => go({ visao: next === 'ranking' ? null : next, classe: null })}
          options={VIEWS.map((id) => ({ id, label: VIEW_LABELS[id] }))}
        />
        {canEdit && view === 'benchmarks' ? (
          <Button variant="primary" onClick={() => setModalClass('')}>
            Cadastrar benchmark
          </Button>
        ) : null}
      </div>

      {view === 'ranking' && !classId ? (
        <RankingPane
          asOf={asOf}
          version={version}
          windowId={windowId}
          onWindow={(id: WindowId) => go({ janela: id === DEFAULT_WINDOW ? null : id })}
          onOpen={(id) => go({ classe: id })}
        />
      ) : null}
      {view === 'ranking' && classId ? (
        <ClassDetail
          key={classId}
          classId={classId}
          asOf={asOf}
          version={version}
          canEdit={canEdit}
          backHref={hrefWith(pathname, search, { classe: null })}
          onRegister={setModalClass}
        />
      ) : null}
      {view === 'benchmarks' ? (
        <BenchmarksPane canEdit={canEdit} version={version} onChanged={reload} />
      ) : null}

      {canEdit && modalClass !== null ? (
        <BenchmarkModal classId={modalClass} onClose={() => setModalClass(null)} onDone={reload} />
      ) : null}
    </section>
  );
}
