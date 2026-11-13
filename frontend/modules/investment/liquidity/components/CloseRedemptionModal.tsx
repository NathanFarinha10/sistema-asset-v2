'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { Redemption } from '../schemas/liquidity.schemas';
import { cancelRedemption, settleRedemption } from '../services/liquidity.service';
import { buildCancelReason } from '../utils/liquidity';

export interface CloseRedemptionModalProps {
  mode: 'settle' | 'cancel';
  redemption: Redemption;
  onClose: () => void;
  /** O resgate foi fechado: a fila recarrega. */
  onDone: () => void;
}

/** Marca o resgate como liquidado (nota opcional) ou o cancela (motivo obrigatório). */
export function CloseRedemptionModal({
  mode,
  redemption,
  onClose,
  onDone,
}: CloseRedemptionModalProps) {
  const settling = mode === 'settle';
  const [text, setText] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const submit = async () => {
    let reason: string | null = null;
    if (!settling) {
      const built = buildCancelReason(text);
      if (!built.ok) {
        setState({ busy: false, error: built.message });
        return;
      }
      reason = built.reason;
    }
    setState({ busy: true, error: null });
    try {
      if (settling) await settleRedemption(redemption.id, text.trim() || null);
      else await cancelRedemption(redemption.id, reason ?? '');
      onDone();
      onClose();
    } catch (error) {
      setState({
        busy: false,
        error:
          error instanceof Error
            ? error.message
            : settling
              ? 'A liquidação não foi registrada.'
              : 'O resgate não foi cancelado.',
      });
    }
  };

  return (
    <Modal
      open
      title={settling ? 'Marcar como liquidado' : 'Cancelar resgate'}
      subtitle={`${redemption.cliente} · ${formatCurrency(redemption.valor)} · liquidação ${formatDate(redemption.data_de_liquidacao)}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Voltar
          </Button>
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Salvando…' : settling ? 'Marcar como liquidado' : 'Cancelar resgate'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          O resgate continua no histórico; só sai da fila de previstos na próxima avaliação.
        </p>
        <Field label={settling ? 'Nota (opcional)' : 'Motivo do cancelamento'}>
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
