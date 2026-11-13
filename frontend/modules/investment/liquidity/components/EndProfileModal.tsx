'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { todayIso } from '@/shared/lib/urlContext';

import type { Profile } from '../schemas/liquidity.schemas';
import { endProfile } from '../services/liquidity.service';
import { buildEndDate } from '../utils/liquidity';

export interface EndProfileModalProps {
  profile: Profile;
  onClose: () => void;
  /** O perfil foi encerrado: a aba recarrega. */
  onDone: () => void;
}

/** Encerra um perfil vigente numa data; o perfil não é apagado, só deixa de valer. */
export function EndProfileModal({ profile, onClose, onDone }: EndProfileModalProps) {
  const [date, setDate] = useState(todayIso());
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const submit = async () => {
    const built = buildEndDate(date);
    if (!built.ok) {
      setState({ busy: false, error: built.message });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await endProfile(profile.id, built.date);
      onDone();
      onClose();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O perfil não foi encerrado.',
      });
    }
  };

  return (
    <Modal
      open
      title="Encerrar perfil"
      subtitle={profile.instrumento}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Encerrando…' : 'Encerrar perfil'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          O perfil continua no histórico; só deixa de valer na data escolhida.
        </p>
        <Field label="Vale até">
          <DateInput value={date} onChange={(event) => setDate(event.target.value)} />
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
