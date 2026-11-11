'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import { holidayFormSchema, HOLIDAY_PLACES } from '../schemas/references.schemas';
import { addHoliday } from '../services/references.service';
import { PLACE_LABELS } from '../utils/references';

export interface NewHolidayModalProps {
  onClose: () => void;
  onCreated: () => void;
}

/** Lança um feriado numa praça. O da praça nacional passa a contar nos prazos daqui em diante. */
export function NewHolidayModal({ onClose, onCreated }: NewHolidayModalProps) {
  const [form, setForm] = useState({ praca: 'nacional', data: '', nome: '' });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    const parsed = holidayFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await addHoliday(parsed.data);
      onCreated();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O feriado não foi lançado.',
      });
    }
  };

  return (
    <Modal
      title="Lançar feriado"
      subtitle="Um feriado que o calendário da ANBIMA não traz."
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Lançando…' : 'Lançar feriado'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          O feriado da praça nacional passa a contar nos prazos calculados daqui em diante. Os
          prazos já gravados não mudam.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Praça">
            <Select value={form.praca} onChange={(event) => set('praca', event.target.value)}>
              {HOLIDAY_PLACES.map((id) => (
                <option key={id} value={id}>
                  {PLACE_LABELS[id]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Data">
            <DateInput value={form.data} onChange={(event) => set('data', event.target.value)} />
          </Field>
        </div>
        <Field label="Nome do feriado">
          <TextInput value={form.nome} onChange={(event) => set('nome', event.target.value)} />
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
