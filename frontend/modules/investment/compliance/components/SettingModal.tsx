'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { todayIso } from '@/shared/lib/urlContext';

import {
  settingFormSchema,
  type ComplianceOverview,
  type SettingRow,
} from '../schemas/compliance.schemas';
import { saveSetting } from '../services/compliance.service';

export interface SettingModalProps {
  overview: ComplianceOverview;
  row: SettingRow;
  onClose: () => void;
  /** A configuração foi salva: a aba recarrega. */
  onDone: () => void;
}

/** Define a base e o perfil de um fundo, com a nota de onde vem a decisão. */
export function SettingModal({ overview, row, onClose, onDone }: SettingModalProps) {
  const [form, setForm] = useState({
    base: row.base,
    perfil: row.perfil,
    nota: '',
    vigencia_desde: todayIso(),
  });
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: boolean }>({
    busy: false,
    error: null,
    done: false,
  });

  const set = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    const parsed = settingFormSchema.safeParse({ ...form, fundo_id: row.fundo_id });
    if (!parsed.success) {
      setState({
        busy: false,
        done: false,
        error: parsed.error.issues[0]?.message ?? 'Confira os campos.',
      });
      return;
    }
    setState({ busy: true, error: null, done: false });
    try {
      await saveSetting(parsed.data);
      setState({ busy: false, error: null, done: true });
      onDone();
    } catch (error) {
      setState({
        busy: false,
        done: false,
        error: error instanceof Error ? error.message : 'A configuração não foi salva.',
      });
    }
  };

  return (
    <Modal
      open
      title="Configurar enquadramento"
      subtitle={row.fundo ?? undefined}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {state.done ? null : (
            <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
              {state.busy ? 'Salvando…' : 'Salvar configuração'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Base da avaliação">
          <Select
            value={form.base}
            disabled={state.done}
            onChange={(event) => set('base', event.target.value)}
          >
            <option value="">Escolha a base…</option>
            {overview.bases.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Perfil">
          <Select
            value={form.perfil}
            disabled={state.done}
            onChange={(event) => set('perfil', event.target.value)}
          >
            <option value="">Escolha o perfil…</option>
            {overview.perfis.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nota" hint="De onde vem a decisão. Pelo menos 5 caracteres.">
          <TextArea
            value={form.nota}
            disabled={state.done}
            onChange={(event) => set('nota', event.target.value)}
          />
        </Field>
        <Field label="Vigente desde">
          <DateInput
            value={form.vigencia_desde}
            disabled={state.done}
            onChange={(event) => set('vigencia_desde', event.target.value)}
          />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
        {state.done ? (
          <p role="status" className="text-body-md text-success">
            Configuração salva.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
