'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import { newProviderFormSchema, type NewProviderForm } from '../schemas/provider.schemas';
import { createProvider } from '../services/provider.service';

export interface NewProviderModalProps {
  onClose: () => void;
  /** Cadastrado: o CNPJ (só dígitos) para abrir a ficha. */
  onSaved: (cnpj: string) => void;
}

/**
 * Cadastra um prestador pelo CNPJ e pelo nome. Serve para quem nenhum fundo usa ainda: quem já
 * aparece nos fundos está na lista sem precisar disto.
 */
export function NewProviderModal({ onClose, onSaved }: NewProviderModalProps) {
  const [form, setForm] = useState<NewProviderForm>({ cnpj: '', nome: '' });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<NewProviderForm>) =>
    setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = newProviderFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      onSaved(await createProvider(parsed.data));
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O prestador não foi cadastrado.',
      });
    }
  };

  return (
    <Modal
      title="Novo prestador"
      subtitle="O prestador se identifica pelo CNPJ"
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Cadastrando…' : 'Cadastrar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="CNPJ" hint="Só os números ou com pontuação.">
          <TextInput
            className="tnum"
            value={form.cnpj}
            onChange={(event) => set({ cnpj: event.target.value })}
          />
        </Field>
        <Field label="Nome">
          <TextInput value={form.nome} onChange={(event) => set({ nome: event.target.value })} />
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
