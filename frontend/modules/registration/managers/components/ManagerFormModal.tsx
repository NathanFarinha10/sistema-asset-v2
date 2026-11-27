'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import {
  CVM_CATEGORIES,
  MANAGER_STATUSES,
  managerFormSchema,
  type ManagerDetail,
  type ManagerForm,
} from '../schemas/manager.schemas';
import { updateManager } from '../services/manager.service';
import { buildPatch, formFromRecord } from '../utils/managerForm';
import { CATEGORY_LABELS, STATUS_LABELS } from '../utils/managerLabels';

export interface ManagerFormModalProps {
  manager: ManagerDetail;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Edita a ficha cadastral e regulatória da gestora. O nome de uso e o CNPJ não se editam aqui: são
 * da organização. Na edição só vai para a API o que mudou, e a versão anterior fica no histórico.
 */
export function ManagerFormModal({ manager, onClose, onSaved }: ManagerFormModalProps) {
  const [form, setForm] = useState<ManagerForm>(formFromRecord(manager.cadastro));
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<ManagerForm>) => setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = managerFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    const patch = buildPatch(manager.cadastro, parsed.data);
    if (Object.keys(patch).length === 0) {
      setState({ busy: false, error: 'Nada mudou.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await updateManager(manager.gestora.id, patch);
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A ficha não foi salva.',
      });
    }
  };

  return (
    <Modal
      title="Editar ficha da gestora"
      subtitle={`${manager.gestora.nome} · a versão anterior fica no histórico`}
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
          <legend className="mb-1 text-body-md font-medium text-ink-heading">Regulatório</legend>
          <Field label="Razão social">
            <TextInput
              value={form.razao_social}
              onChange={(event) => set({ razao_social: event.target.value })}
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Categoria na CVM">
              <Select
                value={form.categoria_cvm}
                onChange={(event) => {
                  const category = CVM_CATEGORIES.find((item) => item === event.target.value);
                  set({ categoria_cvm: category ?? '' });
                }}
              >
                <option value="">Não informada</option>
                {CVM_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Situação">
              <Select
                value={form.situacao}
                onChange={(event) => {
                  const status = MANAGER_STATUSES.find((item) => item === event.target.value);
                  if (status) set({ situacao: status });
                }}
              >
                {MANAGER_STATUSES.map((status) => (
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
            <Field label="Ato de autorização" hint="O número do ato declaratório da CVM.">
              <TextInput
                value={form.ato_autorizacao}
                onChange={(event) => set({ ato_autorizacao: event.target.value })}
              />
            </Field>
            <Field label="Data da autorização">
              <DateInput
                value={form.data_autorizacao}
                onChange={(event) => set({ data_autorizacao: event.target.value })}
              />
            </Field>
            <Field label="Início das atividades">
              <DateInput
                value={form.inicio_atividades}
                onChange={(event) => set({ inicio_atividades: event.target.value })}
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
