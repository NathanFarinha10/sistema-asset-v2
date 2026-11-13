'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { todayIso } from '@/shared/lib/urlContext';

import { saveProfile } from '../services/liquidity.service';
import { buildProfileBody, initialProfileForm, type ProfileForm } from '../utils/liquidity';

export interface ProfileModalProps {
  instrumentId: string;
  instrumentName: string;
  onClose: () => void;
  /** O perfil foi salvo: a aba recarrega. */
  onDone: () => void;
}

/** Informa o perfil de liquidez de uma cota: giro diário, prazo de resgate ou os dois. */
export function ProfileModal({ instrumentId, instrumentName, onClose, onDone }: ProfileModalProps) {
  const [form, setForm] = useState<ProfileForm>(() => initialProfileForm(todayIso()));
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const set = <K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    const built = buildProfileBody(instrumentId, form);
    if (!built.ok) {
      setState({ busy: false, error: built.message });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await saveProfile(built.body);
      onDone();
      onClose();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O perfil não foi salvo.',
      });
    }
  };

  return (
    <Modal
      open
      title="Informar perfil de liquidez"
      subtitle="Informe ao menos o giro diário ou o prazo de resgate."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Salvando…' : 'Salvar perfil'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Instrumento">
          <TextInput value={instrumentName} readOnly />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Giro diário (R$, opcional)" hint="Quanto da cota se negocia por dia.">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.dailyTurnover}
              onChange={(event) => set('dailyTurnover', event.target.value)}
            />
          </Field>
          <Field label="Prazo de resgate (dias, opcional)" hint="Zero é caixa de hoje.">
            <TextInput
              className="tnum"
              inputMode="numeric"
              value={form.term}
              onChange={(event) => set('term', event.target.value)}
            />
          </Field>
        </div>
        <Field label="Nota" hint="De onde vem o perfil: regulamento, administrador ou estimativa.">
          <TextArea value={form.note} onChange={(event) => set('note', event.target.value)} />
        </Field>
        <Field label="Vigente desde">
          <DateInput value={form.since} onChange={(event) => set('since', event.target.value)} />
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
