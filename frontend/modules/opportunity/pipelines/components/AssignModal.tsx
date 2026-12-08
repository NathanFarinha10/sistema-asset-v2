'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import type { PipelineOptions } from '../schemas/pipeline.schemas';

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export interface AssignDestination {
  userId: string | null;
  queue: string | null;
  note: string;
}

/**
 * Atribui a oportunidade de fundo ou o ativo em análise a outra pessoa ou fila (7/12/2026; os
 * Novos Ativos em 8/12/2026): cada etapa pode ser de uma área. O novo responsável recebe uma
 * atividade (nas tarefas, se for pessoa; na fila da área, se for fila) e a do anterior é cancelada.
 * Quem chama diz como gravar (`assign`).
 */
export function AssignModal({
  stageName,
  users,
  queues,
  assign,
  onClose,
  onSaved,
}: {
  stageName: string;
  users: PipelineOptions['usuarios'];
  queues: PipelineOptions['filas_atribuicao'];
  assign: (destination: AssignDestination) => Promise<void>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [target, setTarget] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const save = async () => {
    if (!target) return setState({ busy: false, error: 'Escolha o novo responsável.' });
    setState({ busy: true, error: null });
    try {
      await assign({
        userId: target.startsWith('u:') ? target.slice(2) : null,
        queue: target.startsWith('f:') ? target.slice(2) : null,
        note,
      });
      onSaved();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A atribuição não foi salva.') });
    }
  };
  return (
    <Modal
      title="Atribuir responsável"
      subtitle={`Etapa atual: ${stageName}`}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={state.busy}>
            {state.busy ? 'Atribuindo…' : 'Atribuir'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Novo responsável">
          <Select value={target} onChange={(event) => setTarget(event.target.value)}>
            <option value="">Escolha</option>
            <optgroup label="Pessoas">
              {users.map((u) => (
                <option key={u.id} value={`u:${u.id}`}>
                  {u.nome}
                </option>
              ))}
            </optgroup>
            <optgroup label="Filas">
              {queues.map((q) => (
                <option key={q.id} value={`f:${q.id}`}>
                  Fila {q.nome}
                </option>
              ))}
            </optgroup>
          </Select>
        </Field>
        <Field label="Nota">
          <TextInput value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
