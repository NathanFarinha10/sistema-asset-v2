'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { formatDate } from '@/shared/utils/format';

import type { AssetEventDetail } from '../schemas/assetEvents.schemas';
import { annulFormSchema } from '../schemas/events.schemas';
import { annulAssetEvent } from '../services/assetEvents.service';
import { APPROVALS_ROUTE } from '../utils/events';

export interface AssetAnnulModalProps {
  event: Pick<AssetEventDetail, 'id' | 'instrumento' | 'tipo_nome' | 'data_com'>;
  onClose: () => void;
  /** O pedido foi enviado: a visão recarrega. */
  onDone: () => void;
}

interface AnnulState {
  busy: boolean;
  error: string | null;
  done: boolean;
}

/** Pede a anulação de um evento de ativo; outra pessoa aprova e os lançamentos são estornados. */
export function AssetAnnulModal({ event, onClose, onDone }: AssetAnnulModalProps) {
  const [reason, setReason] = useState('');
  const [state, setState] = useState<AnnulState>({ busy: false, error: null, done: false });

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
      await annulAssetEvent(event.id, parsed.data.motivo);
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

  return (
    <Modal
      open
      title="Anular evento de ativo"
      subtitle={`${event.tipo_nome} de ${event.instrumento}, data com ${formatDate(event.data_com)}.`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {state.done ? null : (
            <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
              {state.busy ? 'Enviando…' : 'Pedir anulação'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          Anular é um pedido: outra pessoa aprova em Atividades › Aprovações, e quem pede não
          aprova. Na aprovação, os lançamentos de todos os livros são estornados. O evento continua
          no histórico, marcado como anulado.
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
            Pedido de anulação aberto. Ele aguarda a aprovação de outra pessoa.{' '}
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
