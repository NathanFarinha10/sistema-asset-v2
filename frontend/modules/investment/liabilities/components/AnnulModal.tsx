'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { Movement } from '../schemas/liabilities.schemas';
import { annulMovement } from '../services/liabilities.service';
import { buildAnnulReason, formatShares } from '../utils/liabilities';

export interface AnnulModalProps {
  movement: Movement;
  onClose: () => void;
  /** A movimentação foi anulada: a página recarrega. */
  onDone: () => void;
}

/** Anula uma movimentação (motivo obrigatório); ela continua no histórico, riscada. */
export function AnnulModal({ movement, onClose, onDone }: AnnulModalProps) {
  const [text, setText] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const submit = async () => {
    const built = buildAnnulReason(text);
    if (!built.ok) {
      setState({ busy: false, error: built.message });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await annulMovement(movement.id, built.reason);
      onDone();
      onClose();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A movimentação não foi anulada.',
      });
    }
  };

  return (
    <Modal
      open
      title="Anular movimentação"
      subtitle={`${movement.tipo_nome ?? movement.tipo} · ${formatShares(movement.cotas)} cotas · ${formatCurrency(movement.valor)} · cotização ${formatDate(movement.data_de_cotizacao)}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Voltar
          </Button>
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Anulando…' : 'Anular movimentação'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          A movimentação continua no histórico, riscada, com o motivo, quem anulou e quando. A
          posição do cotista é recalculada sem ela.
        </p>
        <Field label="Motivo da anulação">
          <TextArea value={text} onChange={(event) => setText(event.target.value)} />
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
