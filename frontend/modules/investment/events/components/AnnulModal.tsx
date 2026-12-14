'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { formatDate } from '@/shared/utils/format';

import { annulFormSchema, type QuotaEvent } from '../schemas/events.schemas';
import { annulEvent } from '../services/events.service';
import { APPROVALS_ROUTE, formatPrecise } from '../utils/events';

export interface AnnulModalProps {
  event: QuotaEvent;
  onClose: () => void;
  /** O pedido foi enviado: a visão recarrega. */
  onDone: () => void;
}

/** Pede a anulação de um evento vigente; outra pessoa aprova. O evento não some do histórico. */
export function AnnulModal({ event, onClose, onDone }: AnnulModalProps) {
  const [reason, setReason] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: boolean }>({
    busy: false,
    error: null,
    done: false,
  });

  const submit = async () => {
    const parsed = annulFormSchema.safeParse({ motivo: reason });
    if (!parsed.success) {
      setState({
        busy: false,
        done: false,
        error: parsed.error.issues[0]?.message ?? 'Confira o motivo.',
      });
      return;
    }
    setState({ busy: true, error: null, done: false });
    try {
      await annulEvent(event.id, parsed.data.motivo);
      setState({ busy: false, error: null, done: true });
      onDone();
    } catch (error) {
      setState({
        busy: false,
        done: false,
        error: error instanceof Error ? error.message : 'O pedido de anulação não foi enviado.',
      });
    }
  };

  const what =
    event.tipo === 'grupamento'
      ? `fator ${formatPrecise(event.fator)}`
      : `${formatPrecise(event.valor_por_cota)} por cota`;

  return (
    <Modal
      open
      title="Excluir evento"
      subtitle={`${event.tipo_nome} de ${formatDate(event.data)}, ${what}.`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {state.done ? null : (
            <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
              {state.busy ? 'Enviando…' : 'Pedir exclusão'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          Excluir é um pedido: outra pessoa aprova em Atividades › Aprovações, e quem pede não
          aprova. O evento não é apagado: continua no histórico, marcado como anulado, e deixa de
          ajustar a cota depois da aprovação.
        </p>
        <Field label="Motivo" hint="Pelo menos 10 caracteres.">
          <TextArea
            value={reason}
            disabled={state.done}
            onChange={(change) => setReason(change.target.value)}
          />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
        {state.done ? (
          <p role="status" className="text-body-md text-success">
            Pedido enviado.{' '}
            <Link
              href={APPROVALS_ROUTE}
              className="text-primary underline-offset-2 hover:underline"
            >
              Abrir Aprovações
            </Link>
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
