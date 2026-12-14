'use client';

import { useState } from 'react';

import { ActionModal, requireReason } from '@/shared/components/ui/ActionModal';
import { Button } from '@/shared/components/ui/Button';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { boletaSignal } from '@/shared/lib/boletaSignal';

import { cancelBoleta } from '../services/movements.service';

/**
 * Cancela uma boleta registrada por engano (`lancar_boleta`). Nada é apagado: a boleta fica no
 * quadro como cancelada, com o motivo. A cumprida por uma movimentação não se cancela: anula-se a
 * movimentação (a API recusa).
 */
export function CancelBoletaButton({ boletaId, subject }: { boletaId: string; subject: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Cancelar boleta ${subject}`}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        Cancelar
      </Button>
      {open ? (
        <ActionModal
          title="Cancelar boleta"
          subtitle={subject}
          submitLabel="Cancelar boleta"
          onSubmit={() => cancelBoleta(boletaId, requireReason(reason))}
          onDone={() => {
            setReason('');
            boletaSignal.notify();
          }}
          onClose={() => setOpen(false)}
        >
          <p className="text-body-md text-ink-secondary">
            A boleta não é apagada: fica no quadro como cancelada, com o motivo, e deixa de contar
            nos alertas.
          </p>
          <Field label="Motivo">
            <TextArea
              rows={3}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </ActionModal>
      ) : null}
    </>
  );
}
