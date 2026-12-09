'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

export interface DeleteRecordProps {
  /** O que sai, para o título e o texto: "a oportunidade", "o ativo", "a relação". */
  noun: string;
  /** O nome do cadastro, para a pessoa conferir que é o certo. */
  name: string;
  /** O que acontece além de sair das telas (atividades canceladas, histórico guardado…). */
  consequence?: ReactNode;
  /** Exclui com o motivo; um `Error` com a mensagem para a pessoa aparece no próprio modal. */
  onDelete: (reason: string) => Promise<void>;
  /** A exclusão deu certo: quem chama fecha a ficha e recarrega a lista. */
  onDeleted: () => void;
}

const MIN_REASON = 5;

/**
 * Excluir um cadastro duplicado ou lançado por engano. A exclusão é lógica (o cadastro some das
 * telas e das contagens, mas fica guardado com quem excluiu e o motivo), então o botão pede o
 * motivo numa confirmação. `destructive` só aparece dentro dela (DESIGN.md › Botões).
 */
export function DeleteRecord({ noun, name, consequence, onDelete, onDeleted }: DeleteRecordProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const close = () => {
    setOpen(false);
    setReason('');
    setState({ busy: false, error: null });
  };
  const submit = async () => {
    const text = reason.trim();
    if (text.length < MIN_REASON) {
      setState({ busy: false, error: `Diga o motivo (pelo menos ${MIN_REASON} caracteres).` });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await onDelete(text);
      close();
      onDeleted();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A exclusão não foi concluída.',
      });
    }
  };
  return (
    <>
      <div>
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          Excluir cadastro
        </Button>
      </div>
      <Modal
        open={open}
        title={`Excluir ${noun}?`}
        subtitle={name}
        onClose={close}
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={state.busy}>
              Cancelar
            </Button>
            <Button variant="destructive" disabled={state.busy} onClick={() => void submit()}>
              {state.busy ? 'Excluindo…' : 'Excluir'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-body-md text-ink-secondary">
            Use para cadastro duplicado ou lançado por engano. Ele deixa de aparecer nas telas e nas
            contagens, mas fica guardado com o motivo e quem excluiu.
          </p>
          {consequence ? <p className="text-body-md text-ink-secondary">{consequence}</p> : null}
          <Field label="Motivo da exclusão" hint="Pelo menos 5 caracteres.">
            <TextArea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
          {state.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {state.error}
            </p>
          ) : null}
        </div>
      </Modal>
    </>
  );
}
