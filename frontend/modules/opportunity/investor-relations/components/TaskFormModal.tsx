'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';

import type { RelationOptions, RelationTask } from '../schemas/relation.schemas';
import { createTask, moveTask, searchParties, updateTask } from '../services/relation.service';

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

/**
 * Nova tarefa de captação ou edição de uma existente. A tarefa vira um item em Atividades, nas
 * Minhas Tarefas de quem responde. Cancelar não apaga: a tarefa sai do quadro e fica no histórico.
 */
export function TaskFormModal({
  options,
  task,
  party,
  onClose,
  onSaved,
}: {
  options: RelationOptions;
  task?: RelationTask;
  /** A relação já escolhida (aberta a partir da ficha dela). */
  party?: { id: string; nome: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [picked, setPicked] = useState<PickerOption | null>(
    party ? { id: party.id, label: party.nome } : null
  );
  const [title, setTitle] = useState(task?.titulo ?? '');
  const [description, setDescription] = useState(task?.descricao ?? '');
  const [priority, setPriority] = useState(task?.prioridade ?? 'media');
  const [due, setDue] = useState(task?.prazo ?? '');
  const [assigneeId, setAssigneeId] = useState(task?.responsavel.id ?? '');
  const [column, setColumn] = useState(
    options.colunas_tarefa.find((c) => c.aberta)?.id ?? 'inicio'
  );
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const lockedParty = Boolean(task ?? party);
  const closed = task ? !options.colunas_tarefa.find((c) => c.id === task.coluna)?.aberta : false;

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setState({ busy: true, error: null });
    try {
      await action();
      onSaved();
    } catch (error) {
      setState({ busy: false, error: errorText(error, fallback) });
    }
  };

  const submit = () => {
    if (title.trim().length < 2) {
      setState({ busy: false, error: 'Título: dê um título à tarefa.' });
      return;
    }
    if (!task && !picked) {
      setState({ busy: false, error: 'Relação: escolha a relação da tarefa.' });
      return;
    }
    const common = {
      titulo: title.trim(),
      descricao: description.trim() || null,
      prioridade: priority,
      prazo: due || null,
      responsavel_id: assigneeId || null,
      contato_id: null,
    };
    if (task) {
      void run(
        () => updateTask(task.id, { ...common, contato_id: undefined }),
        'A tarefa não foi salva.'
      );
    } else {
      void run(
        () => createTask((picked as PickerOption).id, { ...common, coluna: column }),
        'A tarefa não foi criada.'
      );
    }
  };

  return (
    <Modal
      title={task ? 'Tarefa' : 'Nova tarefa'}
      subtitle={
        task ? task.relacao.nome : 'Abre uma atividade nas Minhas Tarefas de quem responde.'
      }
      open
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <div>
            {task && !closed ? (
              <Button
                variant="ghost"
                onClick={() =>
                  void run(() => moveTask(task.id, 'cancelada'), 'A tarefa não foi cancelada.')
                }
                disabled={state.busy}
              >
                Cancelar tarefa
              </Button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={state.busy}>
              Fechar
            </Button>
            {closed ? null : (
              <Button variant="primary" onClick={submit} disabled={state.busy}>
                {state.busy ? 'Salvando…' : task ? 'Salvar' : 'Criar'}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {lockedParty ? null : (
          <Field label="Relação">
            <SearchPicker
              label="Buscar relação"
              value={picked}
              onChange={setPicked}
              search={searchParties}
              placeholder="Nome da relação"
            />
          </Field>
        )}
        <Field label="Título">
          <TextInput
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            disabled={closed}
          />
        </Field>
        <Field label="Descrição">
          <TextArea
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            disabled={closed}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Prioridade">
            <Select
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
              disabled={closed}
            >
              {options.prioridades.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Prazo">
            <DateInput
              value={due}
              onChange={(event) => setDue(event.target.value)}
              disabled={closed}
            />
          </Field>
          <Field label="Responsável" hint={task ? undefined : 'Em branco, você.'}>
            <Select
              value={assigneeId}
              onChange={(event) => setAssigneeId(event.target.value)}
              disabled={closed}
            >
              <option value="">{task ? 'Sem mudança' : 'Eu'}</option>
              {options.usuarios.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </Select>
          </Field>
          {task ? null : (
            <Field label="Coluna">
              <Select value={column} onChange={(event) => setColumn(event.target.value)}>
                {options.colunas_tarefa
                  .filter((c) => c.aberta)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
              </Select>
            </Field>
          )}
        </div>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
