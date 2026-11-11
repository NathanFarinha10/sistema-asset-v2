'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';

import {
  PERSON_ROLES,
  roleFormSchema,
  type PersonOptions,
  type RoleForm,
} from '../schemas/person.schemas';
import { addRole, searchPeople, type RolePayload } from '../services/person.service';
import { ROLE_LABELS } from '../utils/personLabels';

export interface RoleDialogProps {
  personId: string;
  personName: string;
  options: PersonOptions | null;
  /** Data de hoje (AAAA-MM-DD), padrão do início do papel. */
  today: string;
  onClose: () => void;
  onSaved: () => void;
}

/** Atribui um papel à pessoa. "Contato" pede a outra pessoa, de quem esta é contato. */
export function RoleDialog({
  personId,
  personName,
  options,
  today,
  onClose,
  onSaved,
}: RoleDialogProps) {
  const [form, setForm] = useState<RoleForm>({
    papel: 'cotista',
    detalhe: '',
    fundo_id: '',
    de_quem_id: '',
    desde: today,
  });
  const [target, setTarget] = useState<PickerOption | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<RoleForm>) => setForm((current) => ({ ...current, ...change }));
  const isContact = form.papel === 'contato';

  const submit = async () => {
    const parsed = roleFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    if (parsed.data.de_quem_id === personId) {
      setState({ busy: false, error: 'Uma pessoa não é contato de si mesma.' });
      return;
    }
    const data = parsed.data;
    const payload: RolePayload = { papel: data.papel, desde: data.desde };
    if (data.detalhe) payload.detalhe = data.detalhe;
    if (data.fundo_id) payload.fundo_id = data.fundo_id;
    if (data.papel === 'contato') payload.de_quem_id = data.de_quem_id;
    setState({ busy: true, error: null });
    try {
      await addRole(personId, payload);
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O papel não foi atribuído.',
      });
    }
  };

  return (
    <Modal
      title="Atribuir papel"
      subtitle={personName}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Atribuir'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Papel">
            <Select
              value={form.papel}
              onChange={(event) => {
                const papel = PERSON_ROLES.find((role) => role === event.target.value);
                if (!papel) return;
                set({ papel, de_quem_id: papel === 'contato' ? form.de_quem_id : '' });
                if (papel !== 'contato') setTarget(null);
              }}
            >
              {PERSON_ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Desde">
            <DateInput
              value={form.desde}
              onChange={(event) => set({ desde: event.target.value })}
            />
          </Field>
        </div>
        {isContact ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-body-md font-medium text-ink-secondary">Contato de</span>
            <SearchPicker
              label="Buscar a pessoa de quem esta é contato"
              placeholder="Nome ou documento, ao menos 2 letras"
              value={target}
              onChange={(value) => {
                setTarget(value);
                set({ de_quem_id: value?.id ?? '' });
              }}
              search={searchPeople}
              emptyMessage="Nenhuma pessoa com esse nome ou documento."
            />
          </div>
        ) : null}
        <Field label="Fundo" hint="Opcional: o fundo a que o papel se refere.">
          <Select value={form.fundo_id} onChange={(event) => set({ fundo_id: event.target.value })}>
            <option value="">Nenhum fundo</option>
            {(options?.fundos ?? []).map((fund) => (
              <option key={fund.id} value={fund.id}>
                {fund.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Detalhe" hint="Opcional: o cargo, a função, a observação do papel.">
          <TextInput
            value={form.detalhe}
            onChange={(event) => set({ detalhe: event.target.value })}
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
