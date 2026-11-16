'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatNumber } from '@/shared/utils/format';

import type { QueueSummary } from '../schemas/queue.schemas';
import { getSummary, listItems } from '../services/queue.service';
import {
  parseQueueState,
  toItemsApiQuery,
  withQueueState,
  type QueueState,
} from '../utils/queueQuery';

import { QueueItemPanel } from './QueueItemPanel';
import { QueueItemTable } from './QueueItemTable';

const loadSummary = () => getSummary();
const loadItems = (key: string) => listItems(new URLSearchParams(key.split('#')[0]));

const VIEWS: { id: QueueState['view']; label: string }[] = [
  { id: 'na_fila', label: 'Na fila' },
  { id: 'abertos', label: 'Todos os abertos' },
  { id: 'comigo', label: 'Atribuídas' },
  { id: 'fechados', label: 'Finalizadas' },
];

function AreaCard({
  area,
  selected,
  onSelect,
}: {
  area: QueueSummary;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'flex min-w-0 flex-col gap-2 rounded-lg border p-4 text-left transition-colors',
        selected
          ? 'border-primary bg-primary-subdued'
          : 'border-hairline bg-canvas hover:bg-canvas-soft'
      )}
    >
      <span className="text-heading-md text-ink-heading">{area.nome}</span>
      <span className="tnum text-body-md text-ink">
        {formatNumber(area.na_fila)} na fila · {formatNumber(area.com_alguem)} com alguém
      </span>
      <span className="tnum text-caption text-ink-mute">
        {area.espera_max_dias === null
          ? 'Fila vazia'
          : `Espera máxima ${formatNumber(area.espera_max_dias)} d · média ${formatNumber(area.espera_media_dias, 1)} d`}
      </span>
      {area.atrasados > 0 ? (
        <span className="tnum text-caption text-overdue">
          {formatNumber(area.atrasados)} atrasado(s)
        </span>
      ) : null}
    </button>
  );
}

/**
 * Atividades › Filas por área: uma linha por área, mesmo vazia (fila zerada também é
 * informação), e a fila da área escolhida na ordem em que se deveria puxar.
 */
export function QueueBoard() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseQueueState(params, 'na_fila');
  const [version, setVersion] = useState(0);
  const summary = useRemote(`resumo#${version}`, loadSummary);
  const areas = summary?.status === 'ready' ? summary.data : null;
  const area = state.area ?? 'backoffice';
  const items = useRemote(
    `${toItemsApiQuery({ ...state, area }, false).toString()}#${version}`,
    loadItems
  );

  const go = (change: Partial<QueueState>) => {
    const query = withQueueState(new URLSearchParams(params.toString()), change).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const current = areas?.find((a) => a.area === area);
  const data = items?.status === 'ready' ? items.data : null;

  return (
    <section className="flex flex-col gap-6" aria-label="Filas por área">
      {summary?.status === 'loading' ? <LoadingSkeleton variant="figures" /> : null}
      {summary?.status === 'error' ? (
        <ErrorState code={summary.code}>{summary.message}</ErrorState>
      ) : null}
      {areas ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {areas.map((a) => (
            <AreaCard
              key={a.area}
              area={a}
              selected={a.area === area}
              onSelect={() => go({ area: a.area, itemId: null })}
            />
          ))}
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        <h2 className="text-heading-lg text-ink-heading">{current?.nome ?? 'Fila'}</h2>
        <FilterChips<QueueState['view']>
          label="Mostrar"
          value={state.view}
          onChange={(view) => go({ view })}
          options={VIEWS.map((view) => ({ ...view, count: null }))}
        />
        {items?.status === 'loading' ? <LoadingSkeleton variant="table" rows={5} /> : null}
        {items?.status === 'error' ? (
          <ErrorState code={items.code}>{items.message}</ErrorState>
        ) : null}
        {data ? (
          data.itens.length === 0 ? (
            <EmptyState title="Nada aqui">
              {state.view === 'na_fila'
                ? 'Ninguém está esperando nesta fila.'
                : 'Nenhum item nesta visão.'}
            </EmptyState>
          ) : (
            <QueueItemTable
              items={data.itens}
              caption={`Itens da fila ${current?.nome ?? ''}`}
              selectedId={state.itemId}
              onOpen={(itemId) => go({ itemId })}
            />
          )
        ) : null}
      </div>

      <QueueItemPanel
        id={state.itemId}
        fallbackTitle={data?.itens.find((i) => i.id === state.itemId)?.titulo}
        onClose={() => go({ itemId: null })}
        onChanged={() => setVersion((v) => v + 1)}
      />
    </section>
  );
}
