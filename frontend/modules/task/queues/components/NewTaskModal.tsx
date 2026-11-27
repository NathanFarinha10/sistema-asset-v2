'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { RecurrenceFields, type RecurrenceValue } from '@/shared/components/ui/RecurrenceFields';

import { newTaskSchema, type NewTaskForm } from '../schemas/queue.schemas';
import { createTask } from '../services/queue.service';

import { DeskTagPicker } from './DeskTagPicker';

const EMPTY: NewTaskForm = {
  titulo: '',
  descricao: '',
  destino: 'comigo',
  area: '',
  usuario: '',
  mesas: [],
  prioridade: 'media',
  prazo: '',
  repete: false,
  fim: '',
};

const MONTHLY: RecurrenceValue = {
  unidade: 'mes',
  intervalo: 1,
  ancora: 'mesmo_dia',
  deslocamento: 0,
  ajuste: 'anterior',
};

/** A atribuição escolhida no seletor; valor desconhecido cai em "para mim". */
const destinoOf = (value: string): NewTaskForm['destino'] =>
  value === 'area' || value === 'usuario' ? value : 'comigo';

export interface NewTaskModalProps {
  open: boolean;
  areas: { area: string; nome: string }[];
  /** Os usuários a quem se pode atribuir a tarefa direto. */
  people: { id: string; nome: string }[];
  onClose: () => void;
  onCreated: (id: string) => void;
}

/**
 * Nova tarefa, com a atribuição: para mim, na fila de uma área ou direto para um usuário. A
 * recorrente nasce como a primeira ocorrência; concluir abre a próxima pela regra (a da fila volta
 * para a fila; a do usuário, para ele).
 */
export function NewTaskModal({ open, areas, people, onClose, onCreated }: NewTaskModalProps) {
  const [form, setForm] = useState<NewTaskForm>(EMPTY);
  const [rule, setRule] = useState<RecurrenceValue>(MONTHLY);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<NewTaskForm>) => setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = newTaskSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    const task = parsed.data;
    setState({ busy: true, error: null });
    try {
      const created = await createTask({
        titulo: task.titulo,
        descricao: task.descricao || null,
        area: task.destino === 'area' ? task.area : null,
        mesas: task.mesas,
        prioridade: task.prioridade,
        prazo: task.prazo || null,
        para_mim: task.destino === 'comigo',
        responsavel_id: task.destino === 'usuario' ? task.usuario : null,
        recorrencia: task.repete ? { regra: rule, fim: task.fim || null } : null,
      });
      setForm(EMPTY);
      setRule(MONTHLY);
      setState({ busy: false, error: null });
      onCreated(created.id);
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'Não foi possível criar a tarefa.',
      });
    }
  };

  return (
    <Modal
      title="Nova tarefa"
      open={open}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Criando…' : 'Criar tarefa'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Título">
          <TextInput
            value={form.titulo}
            onChange={(event) => set({ titulo: event.target.value })}
          />
        </Field>
        <Field label="Descrição">
          <TextArea
            rows={2}
            value={form.descricao}
            onChange={(event) => set({ descricao: event.target.value })}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Atribuição">
            <Select
              value={form.destino}
              onChange={(event) => set({ destino: destinoOf(event.target.value) })}
            >
              <option value="comigo">Para mim</option>
              <option value="area">Fila</option>
              <option value="usuario">Usuário</option>
            </Select>
          </Field>
          {form.destino === 'area' ? (
            <Field label="Área">
              <Select value={form.area} onChange={(event) => set({ area: event.target.value })}>
                <option value="">Escolha a área</option>
                {areas.map((area) => (
                  <option key={area.area} value={area.area}>
                    {area.nome}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {form.destino === 'usuario' ? (
            <Field label="Usuário">
              <Select
                value={form.usuario}
                onChange={(event) => set({ usuario: event.target.value })}
              >
                <option value="">Escolha o usuário</option>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.nome}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="Prioridade">
            <Select
              value={form.prioridade}
              onChange={(event) =>
                set({ prioridade: event.target.value as NewTaskForm['prioridade'] })
              }
            >
              <option value="urgente">Urgente</option>
              <option value="alta">Alta</option>
              <option value="media">Média</option>
              <option value="baixa">Baixa</option>
            </Select>
          </Field>
          <Field label={form.repete ? 'Prazo da primeira ocorrência' : 'Prazo'}>
            <DateInput
              value={form.prazo}
              onChange={(event) => set({ prazo: event.target.value })}
            />
          </Field>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-body-md font-medium text-ink-secondary">Mesas (opcional)</span>
          <DeskTagPicker value={form.mesas} onChange={(mesas) => set({ mesas })} />
          <span className="text-caption text-ink-mute">
            Etiqueta para o dashboard por mesa; não muda a fila da tarefa.
          </span>
        </div>
        <label className="flex items-center gap-2 text-body-md text-ink">
          <input
            type="checkbox"
            checked={form.repete}
            onChange={(event) => set({ repete: event.target.checked })}
          />
          Tarefa recorrente
        </label>
        {form.repete ? (
          <>
            <RecurrenceFields value={rule} onChange={setRule} onceLabel="Escolha a repetição" />
            <Field label="Repetir até" hint="Em branco, repete até alguém encerrar.">
              <DateInput value={form.fim} onChange={(event) => set({ fim: event.target.value })} />
            </Field>
          </>
        ) : null}
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
