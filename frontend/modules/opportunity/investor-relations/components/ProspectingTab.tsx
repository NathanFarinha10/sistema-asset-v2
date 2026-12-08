'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatMillions, formatNumber } from '@/shared/utils/format';

import type { PartyItem, RelationOptions } from '../schemas/relation.schemas';
import { getDashboard, listParties, moveParty } from '../services/relation.service';
import {
  EMPTY_FILTERS,
  filterParties,
  groupByStage,
  STATUS_LABEL,
  type PartyFilters,
} from '../utils/relationView';

import { PartyExport } from './PartyExport';
import { PartyFilterBar } from './PartyFilterBar';
import { PartyTable } from './PartyTable';

const loadParties = () => listParties();
const loadNumbers = () => getDashboard();

type Scope = 'andamento' | 'ganho' | 'perdido';
type Layout = 'quadro' | 'lista';

function PartyCard({
  party,
  draggable,
  onOpen,
}: {
  party: PartyItem;
  draggable: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      draggable={draggable}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', party.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      onClick={onOpen}
      className="flex w-full flex-col gap-1.5 rounded-md border border-hairline bg-canvas p-3 text-left transition-colors hover:bg-canvas-soft"
    >
      <span className="text-body-md text-ink">{party.nome}</span>
      <span className="flex flex-wrap gap-1">
        {party.tipo_player_nome ? <Pill tone="tag">{party.tipo_player_nome}</Pill> : null}
        {party.classificacao_nome ? <Pill tone="gold">{party.classificacao_nome}</Pill> : null}
        {party.instituicoes.slice(0, 2).map((i) => (
          <Pill key={i.id} tone="tag">
            {i.nome}
          </Pill>
        ))}
      </span>
      <span className="tnum flex flex-wrap gap-x-3 text-caption">
        <span className="text-ink-secondary">
          {party.ticket_estimado === null ? 'Sem ticket' : formatMillions(party.ticket_estimado)}
        </span>
        <span className="text-ink-mute">
          {party.contatos} {party.contatos === 1 ? 'contato' : 'contatos'}
        </span>
      </span>
      {party.tarefas_abertas > 0 ? (
        <span className="tnum text-caption">
          {party.atrasada ? (
            <Pill tone="overdue">
              Atrasada{party.proximo_prazo ? ` · ${formatDate(party.proximo_prazo)}` : ''}
            </Pill>
          ) : (
            <span className="text-ink-mute">
              {party.tarefas_abertas} {party.tarefas_abertas === 1 ? 'tarefa' : 'tarefas'}
              {party.proximo_prazo ? ` · ${formatDate(party.proximo_prazo)}` : ''}
            </span>
          )}
        </span>
      ) : null}
      {party.responsavel?.nome ? (
        <span className="text-caption text-ink-mute">{party.responsavel.nome}</span>
      ) : null}
      {party.motivo_perda ? (
        <span className="text-caption text-ink-mute">Motivo: {party.motivo_perda}</span>
      ) : null}
    </button>
  );
}

/**
 * A prospecção: as relações abertas num quadro por etapa (Início, Entrar em contato, Agendar
 * reunião e Follow-up) ou em lista, com os mesmos filtros do cadastro. Arrastar o cartão muda a
 * etapa; as fechadas e as perdidas se veem à parte. Fechar e perder pedem a ficha (motivo).
 */
export function ProspectingTab({
  options,
  canEdit,
  version,
  openId,
  onOpen,
  onCreate,
  onChanged,
}: {
  options: RelationOptions;
  canEdit: boolean;
  version: number;
  openId: string | null;
  onOpen: (id: string) => void;
  onCreate: () => void;
  onChanged: () => void;
}) {
  const remote = useRemote(`prospeccao#${version}`, loadParties);
  const numbers = useRemote(`prospeccao-numeros#${version}`, loadNumbers);
  const [filters, setFilters] = useState<PartyFilters>(EMPTY_FILTERS);
  const [scope, setScope] = useState<Scope>('andamento');
  const [layout, setLayout] = useState<Layout>('quadro');
  const [moveError, setMoveError] = useState<string | null>(null);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const n = numbers?.status === 'ready' ? numbers.data : null;
  const stages = options.etapas.filter((e) => e.coluna);
  const filtered = filterParties(remote.data, filters);
  const inScope = filtered.filter((p) => p.status === (scope === 'andamento' ? 'aberto' : scope));
  const columns = groupByStage(
    inScope,
    stages.map((s) => s.id)
  );

  const drop = async (id: string, stage: string) => {
    const party = remote.data.find((p) => p.id === id);
    if (!party || party.etapa === stage) return;
    setMoveError(null);
    try {
      await moveParty(id, { etapa: stage });
      onChanged();
    } catch (error) {
      setMoveError(error instanceof Error ? error.message : 'A etapa não mudou.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {n ? (
        <FiguresBand
          compact
          figures={[
            { label: 'Em prospecção', value: formatNumber(n.em_prospeccao.quantidade) },
            {
              label: 'Ticket em aberto',
              value: formatMillions(n.em_prospeccao.ticket),
              context:
                n.em_prospeccao.sem_ticket > 0
                  ? `${formatNumber(n.em_prospeccao.sem_ticket)} sem ticket informado`
                  : undefined,
            },
            { label: 'Paradas há +30 dias', value: formatNumber(n.paradas.quantidade) },
            { label: 'Tarefas atrasadas', value: formatNumber(n.tarefas.atrasadas) },
          ]}
        />
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <FilterChips<Scope>
            label="Mostrar"
            value={scope}
            onChange={setScope}
            options={[
              { id: 'andamento', label: 'Em andamento', count: n?.em_prospeccao.quantidade },
              { id: 'ganho', label: 'Fechadas', count: n?.fechadas },
              { id: 'perdido', label: 'Perdidas', count: n?.perdidas },
            ]}
          />
          {scope === 'andamento' ? (
            <FilterChips<Layout>
              label="Visualização"
              value={layout}
              onChange={setLayout}
              options={[
                { id: 'quadro', label: 'Quadro' },
                { id: 'lista', label: 'Lista' },
              ]}
            />
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PartyExport rows={inScope} name="prospeccao" />
          {canEdit ? (
            <Button variant="primary" onClick={onCreate}>
              Nova relação
            </Button>
          ) : null}
        </div>
      </div>
      <PartyFilterBar options={options} filters={filters} onChange={setFilters} withStage={false} />
      {moveError ? (
        <p role="alert" className="text-body-md text-destructive">
          {moveError}
        </p>
      ) : null}

      {scope === 'andamento' && layout === 'quadro' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {columns.map((column) => {
            const stage = stages.find((s) => s.id === column.id);
            return (
              <section
                key={column.id}
                aria-label={stage?.nome}
                onDragOver={canEdit ? (event) => event.preventDefault() : undefined}
                onDrop={
                  canEdit
                    ? (event) => {
                        event.preventDefault();
                        void drop(event.dataTransfer.getData('text/plain'), column.id);
                      }
                    : undefined
                }
                className="flex min-w-0 flex-col gap-2 rounded-lg bg-canvas-soft p-3"
              >
                <h3 className="flex items-baseline justify-between gap-2 text-heading-sm text-ink-heading">
                  {stage?.nome}
                  <span className="tnum text-caption text-ink-mute">{column.items.length}</span>
                </h3>
                {column.items.length === 0 ? (
                  <p className="py-4 text-center text-caption text-ink-mute">Nenhuma relação</p>
                ) : null}
                {column.items.map((party) => (
                  <PartyCard
                    key={party.id}
                    party={party}
                    draggable={canEdit}
                    onOpen={() => onOpen(party.id)}
                  />
                ))}
              </section>
            );
          })}
        </div>
      ) : inScope.length === 0 && scope !== 'andamento' ? (
        <EmptyState title="Nada aqui">
          Nenhuma relação {scope === 'ganho' ? 'fechada' : 'perdida'} com estes filtros.
        </EmptyState>
      ) : (
        <PartyTable
          rows={inScope}
          selectedId={openId}
          onOpen={onOpen}
          emptyMessage={`Nenhuma relação ${STATUS_LABEL[scope === 'andamento' ? 'aberto' : scope].toLowerCase()} com estes filtros.`}
        />
      )}
    </div>
  );
}
