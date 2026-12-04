'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import { contactFormSchema, type ContactForm } from '../schemas/provider.schemas';
import { addContact } from '../services/provider.service';

export interface ContactDialogProps {
  cnpj: string;
  providerName: string;
  onClose: () => void;
  onSaved: () => void;
}

/** Registra uma pessoa de contato no prestador, com vigência. */
export function ContactDialog({ cnpj, providerName, onClose, onSaved }: ContactDialogProps) {
  const [form, setForm] = useState<ContactForm>({
    nome: '',
    cargo: '',
    email: '',
    telefone: '',
    desde: '',
  });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<ContactForm>) => setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = contactFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await addContact(cnpj, parsed.data);
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O contato não foi registrado.',
      });
    }
  };

  return (
    <Modal
      title="Novo contato"
      subtitle={providerName}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Registrar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Nome">
          <TextInput value={form.nome} onChange={(event) => set({ nome: event.target.value })} />
        </Field>
        <Field label="Cargo ou área" hint="Por exemplo: Operações, Jurídico.">
          <TextInput value={form.cargo} onChange={(event) => set({ cargo: event.target.value })} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="E-mail">
            <TextInput
              type="email"
              value={form.email}
              onChange={(event) => set({ email: event.target.value })}
            />
          </Field>
          <Field label="Telefone">
            <TextInput
              className="tnum"
              value={form.telefone}
              onChange={(event) => set({ telefone: event.target.value })}
            />
          </Field>
        </div>
        <Field label="Contato desde" hint="Em branco: hoje.">
          <DateInput value={form.desde} onChange={(event) => set({ desde: event.target.value })} />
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
