'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { todayIso } from '@/shared/lib/urlContext';

import { endRuleFormSchema, type RuleRow } from '../schemas/compliance.schemas';
import { endRule } from '../services/compliance.service';

export interface EndRuleModalProps {
  rule: RuleRow;
  onClose: () => void;
  /** A regra foi encerrada: a aba recarrega. */
  onDone: () => void;
}

/** Encerra uma regra vigente numa data; a regra não é apagada, só deixa de valer. */
export function EndRuleModal({ rule, onClose, onDone }: EndRuleModalProps) {
  const [date, setDate] = useState(todayIso());
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const submit = async () => {
    const parsed = endRuleFormSchema.safeParse({ ate: date });
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Informe a data.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await endRule(rule.id, parsed.data.ate);
      onDone();
      onClose();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A regra não foi encerrada.',
      });
    }
  };

  return (
    <Modal
      open
      title="Encerrar regra"
      subtitle={rule.nome}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Encerrando…' : 'Encerrar regra'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          A regra continua no histórico; só deixa de valer na data escolhida.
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
