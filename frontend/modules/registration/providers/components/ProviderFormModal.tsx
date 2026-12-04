'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import {
  PROVIDER_STATUSES,
  providerFormSchema,
  type ProviderDetail,
  type ProviderForm,
} from '../schemas/provider.schemas';
import { updateProvider } from '../services/provider.service';
import { buildPatch, formFromRecord } from '../utils/providerForm';
import { STATUS_LABELS } from '../utils/providerLabels';

export interface ProviderFormModalProps {
  provider: ProviderDetail;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Edita a ficha cadastral do prestador. O CNPJ não se edita: é a identidade. Na edição só vai para
 * a API o que mudou, e a versão anterior fica no histórico.
 */
export function ProviderFormModal({ provider, onClose, onSaved }: ProviderFormModalProps) {
  const [form, setForm] = useState<ProviderForm>(formFromRecord(provider.cadastro));
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<ProviderForm>) => setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = providerFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    const patch = buildPatch(provider.cadastro, parsed.data);
    if (Object.keys(patch).length === 0) {
      setState({ busy: false, error: 'Nada mudou.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await updateProvider(provider.prestador.cnpj, patch);
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A ficha não foi salva.',
      });
    }
  };

  const namedInFunds = provider.prestador.nomes_nos_fundos;

  return (
    <Modal
      title="Editar ficha do prestador"
      subtitle={`${provider.prestador.nome} · a versão anterior fica no histórico`}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 text-body-md font-medium text-ink-heading">Identificação</legend>
          <Field
            label="Nome de uso"
            hint={
              namedInFunds.length > 0
                ? `Em branco: vale o nome dos fundos (${namedInFunds.join('; ')}).`
                : 'Como o prestador é chamado no dia a dia.'
            }
          >
            <TextInput value={form.nome} onChange={(event) => set({ nome: event.target.value })} />
          </Field>
          <Field label="Razão social">
            <TextInput
              value={form.razao_social}
              onChange={(event) => set({ razao_social: event.target.value })}
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Situação">
              <Select
                value={form.situacao}
                onChange={(event) => {
                  const status = PROVIDER_STATUSES.find((item) => item === event.target.value);
                  if (status) set({ situacao: status });
                }}
              >
                {PROVIDER_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Código CVM" hint="Só dígitos.">
              <TextInput
                className="tnum"
                value={form.codigo_cvm}
                onChange={(event) => set({ codigo_cvm: event.target.value })}
              />
            </Field>
            <Field label="Código ANBIMA">
              <TextInput
                className="tnum"
                value={form.codigo_anbima}
                onChange={(event) => set({ codigo_anbima: event.target.value })}
              />
            </Field>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 text-body-md font-medium text-ink-heading">Contato</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Site">
              <TextInput
                value={form.site}
                onChange={(event) => set({ site: event.target.value })}
              />
            </Field>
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
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 text-body-md font-medium text-ink-heading">Endereço</legend>
          <Field label="Logradouro">
            <TextInput
              value={form.endereco}
              onChange={(event) => set({ endereco: event.target.value })}
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Cidade">
              <TextInput
                value={form.cidade}
                onChange={(event) => set({ cidade: event.target.value })}
              />
            </Field>
            <Field label="UF">
              <TextInput
                maxLength={2}
                value={form.uf}
                onChange={(event) => set({ uf: event.target.value.toUpperCase() })}
              />
            </Field>
            <Field label="CEP">
              <TextInput
                className="tnum"
                value={form.cep}
                onChange={(event) => set({ cep: event.target.value })}
              />
            </Field>
          </div>
        </fieldset>

        <Field label="Observações">
          <TextArea
            rows={3}
            value={form.observacoes}
            onChange={(event) => set({ observacoes: event.target.value })}
          />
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
