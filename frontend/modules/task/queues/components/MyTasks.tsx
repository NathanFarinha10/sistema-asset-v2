'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { QueueItem } from '../schemas/queue.schemas';
import { getSummary, listItems, listPeople } from '../services/queue.service';
import { DUE_BUCKETS, label, ORIGIN_LABELS, PRIORITY_LABELS } from '../types/queue.types';
import { parseQueueState, withQueueState } from '../utils/queueQuery';
import {
  CHOICE_FILTERS,
  filterTasks,
  parseTaskFilters,
  taskCodeLabel,
  taskFilterOptions,
  withTaskFilters,
  type ChoiceFilter,
} from '../utils/taskFilters';

import { NewTaskModal } from './NewTaskModal';
import { QueueItemPanel } from './QueueItemPanel';
import { QueueItemTable } from './QueueItemTable';
import { TaskFilterBar } from './TaskFilterBar';

const loadMine = (key: string) =>
  listItems(
    new URLSearchParams({ visao: key.startsWith('fechados') ? 'fechados_comigo' : 'comigo' })
  );
const loadAreas = () => getSummary();
const loadPeople = () => listPeople();

type Layout = 'lista' | 'quadro';
type Scope = 'comigo' | 'fechados';

function TaskCard({ item, onOpen }: { item: QueueItem; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-1 rounded-md border border-hairline bg-canvas p-3 text-left transition-colors hover:bg-canvas-soft"
    >
      <span className="text-body-md text-ink">{item.titulo}</span>
      <span className="text-caption text-ink-mute">
        <span className="tnum">{taskCodeLabel(item.codigo)}</span> ·{' '}
        {label(ORIGIN_LABELS, item.origem)}
        {item.area_nome ? ` · ${item.area_nome}` : ''}
      </span>
      <span className="flex flex-wrap items-center gap-x-2 text-caption">
        <span className="text-ink-secondary">{label(PRIORITY_LABELS, item.prioridade)}</span>
        {item.prazo ? (
          <span className={cn('tnum', item.atrasado ? 'text-overdue' : 'text-ink-mute')}>
            {formatDate(item.prazo)}
          </span>
        ) : null}
        {item.situacao === 'aguardando_terceiro' ? (
          <span className="text-ink-mute">aguardando terceiro</span>
        ) : null}
        {item.recorrencia ? <span className="text-ink-mute">recorrente</span> : null}
      </span>
    </button>
  );
}

/** O quadro: uma coluna por faixa de prazo. A faixa vem da API; a tela só distribui. */
function TaskBoard({ items, onOpen }: { items: QueueItem[]; onOpen: (id: string) => void }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {DUE_BUCKETS.map((bucket) => {
        const inBucket = items.filter((item) => item.faixa_prazo === bucket.id);
        return (
          <section
            key={bucket.id}
            aria-label={bucket.label}
            className="flex min-w-0 flex-col gap-2 rounded-lg bg-canvas-soft p-3"
          >
            <h3
              className={cn(
                'flex items-baseline justify-between text-heading-md',
                bucket.id === 'atrasado' && inBucket.length > 0
                  ? 'text-overdue'
                  : 'text-ink-heading'
              )}
            >
              {bucket.label}
              <span className="tnum text-caption text-ink-mute">
                {formatNumber(inBucket.length)}
              </span>
            </h3>
            {inBucket.length === 0 ? (
              <p className="text-caption text-ink-mute">Nada aqui.</p>
            ) : (
              inBucket.map((item) => (
                <TaskCard key={item.id} item={item} onOpen={() => onOpen(item.id)} />
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}

/**
 * Atividades › Minhas tarefas: tudo que está com a pessoa (tarefas, etapas da esteira,
 * obrigações da agenda, solicitações e pendências), em lista ou em quadro por prazo.
 */
export function MyTasks() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseQueueState(params, 'comigo');
  const scope: Scope = state.view === 'fechados' ? 'fechados' : 'comigo';
  const layout: Layout = params.get('modo') === 'quadro' ? 'quadro' : 'lista';
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const items = useRemote(`${scope}#${version}`, loadMine);
  const areas = useRemote(creating ? 'areas' : null, loadAreas);
  const people = useRemote(creating ? 'pessoas' : null, loadPeople);

  const go = (change: Parameters<typeof withQueueState>[1], mode?: Layout) => {
    const next = withQueueState(new URLSearchParams(params.toString()), change);
    if (mode) {
      if (mode === 'quadro') next.set('modo', 'quadro');
      else next.delete('modo');
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const data = items?.status === 'ready' ? items.data : null;

  // Os filtros (27/11/2026): a busca é da tela; os de escolha ficam na URL. Rodam sobre os itens que
  // a API devolveu; a tela só escolhe quais mostrar.
  const [search, setSearch] = useState('');
  const filters = parseTaskFilters(params, search);
  const all = data?.itens ?? [];
  const visible = filterTasks(all, filters);
  const options = taskFilterOptions(all, filters);
  const replaceQuery = (next: URLSearchParams) => {
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const setChoice = (key: ChoiceFilter, value: string) =>
    replaceQuery(withTaskFilters(new URLSearchParams(params.toString()), { [key]: value }));
  const clearFilters = () => {
    setSearch('');
    replaceQuery(
      withTaskFilters(
        new URLSearchParams(params.toString()),
        Object.fromEntries(CHOICE_FILTERS.map((key) => [key, '']))
      )
    );
  };

  return (
    <section className="flex flex-col gap-4" aria-label="Minhas tarefas">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips<Scope>
          label="Mostrar"
          value={scope}
          onChange={(view) => go({ view, itemId: null })}
          options={[
            { id: 'comigo', label: 'Em Aberto', count: null },
            { id: 'fechados', label: 'Finalizadas', count: null },
          ]}
        />
        {/* À direita: como ver as tarefas e a ação principal da tela (pedido de 27/11/2026). */}
        <div className="flex flex-wrap items-center gap-4">
          <FilterChips<Layout>
            label="Formato"
            value={layout}
            onChange={(mode) => go({}, mode)}
            options={[
              { id: 'lista', label: 'Ver em Lista', count: null },
              { id: 'quadro', label: 'Ver em Quadro', count: null },
            ]}
          />
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nova tarefa
          </Button>
        </div>
      </div>

      {items?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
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
        />
      ) : null}
      {data ? (
        all.length === 0 ? (
          <EmptyState
            title={scope === 'comigo' ? 'Nada atribuído a você agora' : 'Nada finalizado ainda'}
          >
            {scope === 'comigo'
              ? 'O que você puxar de uma fila, o que delegarem a você e as tarefas que criar aparecem aqui.'
              : 'As tarefas que você finalizou, ou que foram canceladas com você, aparecem aqui.'}
          </EmptyState>
        ) : visible.length === 0 ? (
          <EmptyState title="Nenhuma tarefa com esses filtros">
            <Button variant="secondary" onClick={clearFilters}>
              Limpar filtros
            </Button>
          </EmptyState>
        ) : layout === 'quadro' && scope === 'comigo' ? (
          <TaskBoard items={visible} onOpen={(itemId) => go({ itemId })} />
        ) : (
          <QueueItemTable
            items={visible}
            caption="Minhas tarefas"
            selectedId={state.itemId}
            onOpen={(itemId) => go({ itemId })}
            showArea
          />
        )
      ) : null}

      <QueueItemPanel
        id={state.itemId}
        fallbackTitle={data?.itens.find((i) => i.id === state.itemId)?.titulo}
        onClose={() => go({ itemId: null })}
        onChanged={() => setVersion((v) => v + 1)}
      />
      <NewTaskModal
        open={creating}
        areas={
          areas?.status === 'ready' ? areas.data.map((a) => ({ area: a.area, nome: a.nome })) : []
        }
        people={
          people?.status === 'ready' ? people.data.map((p) => ({ id: p.id, nome: p.nome })) : []
        }
        onClose={() => setCreating(false)}
        onCreated={(itemId) => {
          setCreating(false);
          setVersion((v) => v + 1);
          go({ itemId });
        }}
      />
    </section>
  );
}
