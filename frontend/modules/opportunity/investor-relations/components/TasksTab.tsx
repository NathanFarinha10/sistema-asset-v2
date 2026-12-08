'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { RelationOptions, RelationTask } from '../schemas/relation.schemas';
import { getDashboard, listTasks, moveTask } from '../services/relation.service';
import { groupTasksByColumn, PRIORITY_TONES } from '../utils/relationView';

import { TaskFormModal } from './TaskFormModal';

const loadTasks = () => listTasks();
const loadNumbers = () => getDashboard();

function TaskCard({
  task,
  draggable,
  onOpen,
  onOpenParty,
}: {
  task: RelationTask;
  draggable: boolean;
  onOpen: () => void;
  onOpenParty: () => void;
}) {
  return (
    <div
      draggable={draggable}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', task.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      className="flex flex-col gap-1.5 rounded-md border border-hairline bg-canvas p-3"
    >
      <span className="flex flex-wrap items-center gap-2">
        <Pill tone={PRIORITY_TONES[task.prioridade] ?? 'neutral'}>
          {task.prioridade_nome ?? task.prioridade}
        </Pill>
        {task.atrasada ? <Pill tone="overdue">Atrasada</Pill> : null}
      </span>
      <button type="button" onClick={onOpen} className="text-left text-body-md text-ink">
        {task.titulo}
      </button>
      <button
        type="button"
        onClick={onOpenParty}
        className="w-fit text-left text-caption text-primary underline-offset-2 hover:underline"
      >
        {task.relacao.nome}
      </button>
      <span className="tnum flex flex-wrap gap-x-3 text-caption text-ink-mute">
        {task.prazo ? <span>{formatDate(task.prazo)}</span> : <span>Sem prazo</span>}
        {task.responsavel.nome ? <span>{task.responsavel.nome}</span> : null}
      </span>
    </div>
  );
}

/**
 * O quadro de tarefas de captação: Início, Entrar em contato, Agendar reunião e Follow-up, mais as
 * concluídas dos últimos 30 dias. Cada tarefa também aparece em Atividades, para quem responde.
 * Arrastar muda a coluna; soltar em Concluídas encerra a tarefa e resolve a atividade.
 */
export function TasksTab({
  options,
  canEdit,
  version,
  openTaskId,
  onOpenTask,
  onOpenParty,
  onChanged,
}: {
  options: RelationOptions;
  canEdit: boolean;
  version: number;
  openTaskId: string | null;
  onOpenTask: (id: string | null) => void;
  onOpenParty: (id: string) => void;
  onChanged: () => void;
}) {
  const remote = useRemote(`tarefas#${version}`, loadTasks);
  const numbers = useRemote(`tarefas-numeros#${version}`, loadNumbers);
  const [assignee, setAssignee] = useState('');
  const [creating, setCreating] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const n = numbers?.status === 'ready' ? numbers.data : null;
  const visible = remote.data.filter((t) => !assignee || t.responsavel.id === assignee);
  const columns = options.colunas_tarefa.filter((c) => c.id !== 'cancelada');
  const grouped = groupTasksByColumn(
    visible,
    columns.map((c) => c.id)
  );
  const open = openTaskId ? remote.data.find((t) => t.id === openTaskId) : undefined;

  const drop = async (id: string, column: string) => {
    const task = remote.data.find((t) => t.id === id);
    if (!task || task.coluna === column) return;
    setMoveError(null);
    try {
      await moveTask(id, column);
      onChanged();
    } catch (error) {
      setMoveError(error instanceof Error ? error.message : 'A tarefa não foi movida.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {n ? (
        <FiguresBand
          compact
          figures={[
            { label: 'Tarefas abertas', value: formatNumber(n.tarefas.abertas) },
            { label: 'Atrasadas', value: formatNumber(n.tarefas.atrasadas) },
            { label: 'Concluídas (30 dias)', value: formatNumber(n.tarefas.concluidas_30d) },
          ]}
        />
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label="Responsável" className="w-56">
          <Select value={assignee} onChange={(event) => setAssignee(event.target.value)}>
            <option value="">Todos</option>
            {options.usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome}
              </option>
            ))}
          </Select>
        </Field>
        {canEdit ? (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nova tarefa
          </Button>
        ) : null}
      </div>
      {moveError ? (
        <p role="alert" className="text-body-md text-destructive">
          {moveError}
        </p>
      ) : null}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
        {grouped.map((column) => {
          const meta = columns.find((c) => c.id === column.id);
          return (
            <section
              key={column.id}
              aria-label={meta?.nome}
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
                {meta?.nome}
                <span className="tnum text-caption text-ink-mute">{column.items.length}</span>
              </h3>
              {column.items.length === 0 ? (
                <p className="py-4 text-center text-caption text-ink-mute">Nenhuma tarefa</p>
              ) : null}
              {column.items.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  draggable={canEdit && meta?.aberta === true}
                  onOpen={() => onOpenTask(task.id)}
                  onOpenParty={() => onOpenParty(task.relacao.id)}
                />
              ))}
            </section>
          );
        })}
      </div>
      {creating ? (
        <TaskFormModal
          options={options}
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            onChanged();
          }}
        />
      ) : null}
      {open ? (
        <TaskFormModal
          key={open.id}
          options={options}
          task={open}
          onClose={() => onOpenTask(null)}
          onSaved={() => {
            onOpenTask(null);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}
