'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatNumber } from '@/shared/utils/format';

import { listItems } from '../services/queue.service';
import {
  countByKind,
  parseQueueState,
  toItemsApiQuery,
  withQueueState,
  type QueueState,
} from '../utils/queueQuery';

import { QueueItemPanel } from './QueueItemPanel';
import { QueueItemTable } from './QueueItemTable';

const loadItems = (key: string) => listItems(new URLSearchParams(key.split('#')[0]));

const VIEWS: { id: QueueState['view']; label: string }[] = [
  { id: 'abertos', label: 'Abertas' },
  { id: 'comigo', label: 'Comigo' },
  { id: 'fechados', label: 'Resolvidas e canceladas' },
];

/**
 * Atividades › Pendências de dados: o que não fechou no dado (cadastro, ingestão), com dono e
 * prazo. Agrupa por tipo; o item abre o painel com o que não fechou e onde se resolve.
 */
export function PendencyCatalog() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseQueueState(params, 'abertos');
  const [version, setVersion] = useState(0);
  // Os tipos se contam sobre a lista inteira da visão; o tipo escolhido filtra na tela.
  const remote = useRemote(
    `${toItemsApiQuery({ ...state, kind: null }, true).toString()}#${version}`,
    loadItems
  );

  const go = (change: Partial<QueueState>) => {
    const query = withQueueState(new URLSearchParams(params.toString()), change).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const data = remote?.status === 'ready' ? remote.data : null;
  const kinds = data ? countByKind(data.itens) : [];
  const shown = data ? data.itens.filter((item) => !state.kind || item.tipo === state.kind) : [];

  return (
    <section className="flex flex-col gap-4" aria-label="Pendências de dados">
      <FilterChips<QueueState['view']>
        label="Situação"
        value={state.view}
        onChange={(view) => go({ view, kind: null })}
        options={VIEWS.map((view) => ({ ...view, count: null }))}
      />
      {kinds.length > 0 ? (
        <FilterChips<string>
          label="Tipo"
          value={state.kind ?? 'todos'}
          onChange={(kind) => go({ kind: kind === 'todos' ? null : kind })}
          options={[
            { id: 'todos', label: 'Todos', count: data?.itens.length ?? null },
            ...kinds.map((k) => ({ id: k.kind, label: k.label, count: k.count })),
          ]}
        />
      ) : null}

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {data ? (
        shown.length === 0 ? (
          <EmptyState title="Nenhuma pendência nesta visão">
            O que não fecha no cadastro e na ingestão aparece aqui, com dono e prazo.
          </EmptyState>
        ) : (
          <>
            <QueueItemTable
              items={shown}
              caption="Pendências de dados"
              selectedId={state.itemId}
              onOpen={(itemId) => go({ itemId })}
              showArea
            />
            <p className="tnum text-body-md text-ink-secondary">
              {formatNumber(shown.length)} pendências
              {data.itens.length >= data.limite
                ? ` (as ${formatNumber(data.limite)} mais recentes)`
                : ''}
            </p>
          </>
        )
      ) : null}

      <QueueItemPanel
        id={state.itemId}
        fallbackTitle={shown.find((i) => i.id === state.itemId)?.titulo}
        onClose={() => go({ itemId: null })}
        onChanged={() => setVersion((v) => v + 1)}
      />
    </section>
  );
}
