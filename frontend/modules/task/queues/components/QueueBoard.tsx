'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatNumber } from '@/shared/utils/format';

import { useTaskFilters } from '../hooks/useTaskFilters';
import type { QueueManager, QueueSummary } from '../schemas/queue.schemas';
import { getSummaryByManager, listItems } from '../services/queue.service';
import {
  parseQueueState,
  toItemsApiQuery,
  withQueueState,
  type QueueState,
} from '../utils/queueQuery';
import { parseTaskFilters } from '../utils/taskFilters';

import { QueueItemPanel } from './QueueItemPanel';
import { QueueItemTable } from './QueueItemTable';
import { TaskFilterBar } from './TaskFilterBar';

/** A chave do resumo leva a gestora escolhida (vazia = todas): `versão#gestora`. */
const loadSummary = (key: string) => getSummaryByManager(key.split('#')[1] || undefined);
const loadItems = (key: string) => listItems(new URLSearchParams(key.split('#')[0]));

const VIEWS: { id: QueueState['view']; label: string }[] = [
  { id: 'na_fila', label: 'Na fila' },
  { id: 'abertos', label: 'Em Aberto' },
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
        'flex min-w-0 flex-col gap-2 rounded-lg border px-4 py-3 text-left transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        selected
          ? 'border-primary bg-primary-subdued'
          : 'border-hairline bg-canvas hover:bg-canvas-soft'
      )}
    >
      {/* Em cima, o nome e, só se houver, o atraso: é o que pede atenção. */}
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-body-md font-medium text-ink-heading">{area.nome}</span>
        {area.atrasados > 0 ? (
          <Pill tone="overdue">
            {formatNumber(area.atrasados)} {area.atrasados === 1 ? 'atrasado' : 'atrasados'}
          </Pill>
        ) : null}
      </span>
      {/* No meio, o número que importa: quantos esperam alguém. */}
      <span className="flex items-baseline gap-2">
        <span
          className={cn(
            'tnum text-figure-xl',
            area.na_fila === 0 ? 'text-ink-mute' : 'text-ink-heading'
          )}
        >
          {formatNumber(area.na_fila)}
        </span>
        <span className="text-caption text-ink-mute">na fila</span>
      </span>
      {/* Embaixo, quantas já têm responsável. A espera é indicador de painel (Operações), e não deste
          quadro (pedido de 27/11/2026). */}
      <span className="tnum text-caption text-ink-mute">
        {formatNumber(area.com_alguem)} Atribuídas em Aberto
      </span>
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
  // A gestora escolhida (`?gestora=`) vale para os cartões das áreas, que o servidor soma.
  const manager = parseTaskFilters(params).gestora;
  const summary = useRemote(`resumo#${manager}#${version}`, loadSummary);
  const areas = summary?.status === 'ready' ? summary.data.areas : null;
  // As gestoras não mudam com a escolha; guarda as últimas para o seletor não piscar ao recarregar.
  const [managers, setManagers] = useState<QueueManager[]>([]);
  if (summary?.status === 'ready' && summary.data.managers !== managers) {
    setManagers(summary.data.managers);
  }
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
  // Os mesmos filtros de Minhas tarefas; a área não entra, porque a lista já é de uma área só.
  const all = data?.itens ?? [];
  const {
    filters,
    options,
    visible,
    setSearch,
    setChoice,
    clear: clearFilters,
  } = useTaskFilters(all, ['fila']);

  return (
    <section className="flex flex-col gap-6" aria-label="Filas por área">
      {summary?.status === 'loading' ? <LoadingSkeleton variant="figures" /> : null}
      {summary?.status === 'error' ? (
        <ErrorState code={summary.code}>{summary.message}</ErrorState>
      ) : null}
      {managers.length > 1 || manager !== '' ? (
        <FilterChips<string>
          label="Gestora"
          value={manager}
          onChange={(cnpj) => setChoice('gestora', cnpj)}
          options={[
            { id: '', label: 'Todas', count: null },
            ...managers.map((m) => ({ id: m.cnpj, label: m.nome ?? m.cnpj, count: m.abertas })),
          ]}
        />
      ) : null}
      {areas ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
        {data && all.length > 0 ? (
          <TaskFilterBar
            filters={filters}
            options={options}
            onSearch={setSearch}
            onChoice={setChoice}
            onClear={clearFilters}
            shown={visible.length}
            total={all.length}
            omit={['fila', 'gestora']}
          />
        ) : null}
        {data ? (
          all.length === 0 ? (
            <EmptyState title="Nada aqui">
              {state.view === 'na_fila'
                ? 'Ninguém está esperando nesta fila.'
                : 'Nenhum item nesta visão.'}
            </EmptyState>
          ) : visible.length === 0 ? (
            <EmptyState title="Nenhuma tarefa com esses filtros">
              <Button variant="secondary" onClick={clearFilters}>
                Limpar filtros
              </Button>
            </EmptyState>
          ) : (
            <QueueItemTable
              items={visible}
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
