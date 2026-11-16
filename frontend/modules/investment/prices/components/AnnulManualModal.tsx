'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { formatDate } from '@/shared/utils/format';

import type { ManualPrice } from '../schemas/prices.schemas';
import { annulManualPrice } from '../services/prices.service';
import { ANNUL_MODAL_INTRO, APPROVALS_ROUTE, buildAnnulBody, formatPrice } from '../utils/prices';

export interface AnnulManualModalProps {
  assetName: string;
  price: Pick<ManualPrice, 'id' | 'data' | 'preco'>;
  onClose: () => void;
  /** O pedido foi enviado: a visão recarrega. */
  onDone: () => void;
}

interface AnnulState {
  busy: boolean;
  error: string | null;
  done: boolean;
}

/** Pede a anulação de um preço manual vigente; outra pessoa aprova. */
export function AnnulManualModal({ assetName, price, onClose, onDone }: AnnulManualModalProps) {
  const [reason, setReason] = useState('');
  const [state, setState] = useState<AnnulState>({ busy: false, error: null, done: false });

  const submit = async () => {
    const built = buildAnnulBody(reason);
    if (!built.ok) {
      setState({ busy: false, done: false, error: built.message });
      return;
    }
    setState({ busy: true, error: null, done: false });
    try {
      await annulManualPrice(price.id, built.body);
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
      title="Anular preço manual"
      subtitle={`${assetName}: ${formatPrice(price.preco)} em ${formatDate(price.data)}.`}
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
        <p className="text-body-md text-ink-mute">{ANNUL_MODAL_INTRO}</p>
        <Field label="Motivo" hint="Pelo menos 10 caracteres.">
          <TextArea
            value={reason}
            disabled={state.done}
            onChange={(event) => setReason(event.target.value)}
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
