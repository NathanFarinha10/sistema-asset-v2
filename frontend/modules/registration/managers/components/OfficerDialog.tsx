'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import { OFFICER_ROLES, officerFormSchema, type OfficerForm } from '../schemas/manager.schemas';
import { addOfficer } from '../services/manager.service';
import { OFFICER_LABELS } from '../utils/managerLabels';

export interface OfficerDialogProps {
  managerId: string;
  managerName: string;
  /** Os cargos de diretor que já têm alguém vigente: ficam desabilitados. */
  occupied: readonly string[];
  onClose: () => void;
  onSaved: () => void;
}

/** O diretor é um só por cargo, vigente; para trocar, encerra-se o atual primeiro. */
export function OfficerDialog({
  managerId,
  managerName,
  occupied,
  onClose,
  onSaved,
}: OfficerDialogProps) {
  const firstFree = OFFICER_ROLES.find((role) => !occupied.includes(role)) ?? 'outro';
  const [form, setForm] = useState<OfficerForm>({
    cargo: firstFree,
    outro_cargo: '',
    nome: '',
    email: '',
    telefone: '',
    desde: '',
  });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<OfficerForm>) => setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = officerFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await addOfficer(managerId, parsed.data);
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O responsável não foi registrado.',
      });
    }
  };

  return (
    <Modal
      title="Novo responsável"
      subtitle={managerName}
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
        <Field
          label="Cargo"
          hint="O diretor é um só por cargo. Para trocar, encerre o atual antes."
        >
          <Select
            value={form.cargo}
            onChange={(event) => {
              const role = OFFICER_ROLES.find((item) => item === event.target.value);
              if (role) set({ cargo: role });
            }}
          >
            {OFFICER_ROLES.map((role) => (
              <option key={role} value={role} disabled={occupied.includes(role)}>
                {OFFICER_LABELS[role]}
                {occupied.includes(role) ? ' (ocupado)' : ''}
              </option>
            ))}
          </Select>
        </Field>
        {form.cargo === 'outro' ? (
          <Field label="Qual cargo?" hint="Digite o nome do cargo, por extenso.">
            <TextInput
              maxLength={80}
              value={form.outro_cargo}
              onChange={(event) => set({ outro_cargo: event.target.value })}
            />
          </Field>
        ) : null}
        <Field label="Nome">
          <TextInput value={form.nome} onChange={(event) => set({ nome: event.target.value })} />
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
        <Field label="No cargo desde" hint="Em branco: hoje.">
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
