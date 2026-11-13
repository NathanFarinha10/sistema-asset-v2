'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { todayIso } from '@/shared/lib/urlContext';

import type { Scenario } from '../schemas/risk.schemas';
import { endScenario } from '../services/risk.service';
import { buildEndDate } from '../utils/risk';

export interface EndScenarioModalProps {
  scenario: Scenario;
  onClose: () => void;
  /** O cenário foi encerrado: a aba recarrega. */
  onDone: () => void;
}

/** Encerra um cenário vigente numa data; o cenário não é apagado, só deixa de valer. */
export function EndScenarioModal({ scenario, onClose, onDone }: EndScenarioModalProps) {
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
      await endScenario(scenario.id, built.date);
      onDone();
      onClose();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O cenário não foi encerrado.',
      });
    }
  };

  return (
    <Modal
      open
      title="Encerrar cenário"
      subtitle={scenario.nome}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Encerrando…' : 'Encerrar cenário'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          O cenário continua no histórico; só deixa de valer na data escolhida. Avalie de novo para
          o risco deixar de usá-lo.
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
