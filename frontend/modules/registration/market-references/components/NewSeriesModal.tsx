'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import {
  newSeriesFormSchema,
  SERIES_CATEGORIES,
  SERIES_TYPES,
} from '../schemas/references.schemas';
import { createSeries } from '../services/references.service';
import { SERIES_CATEGORY_LABELS, SERIES_TYPE_LABELS } from '../utils/references';

export interface NewSeriesModalProps {
  onClose: () => void;
  onCreated: () => void;
}

/** Nova série do SGS do Banco Central: o número é conferido na fonte e o histórico entra na hora. */
export function NewSeriesModal({ onClose, onCreated }: NewSeriesModalProps) {
  const [form, setForm] = useState({
    codigo: '',
    nome: '',
    tipo: 'taxa_diaria',
    numero_sgs: '',
    unidade: '',
    categoria: 'juros',
  });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    const parsed = newSeriesFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await createSeries(parsed.data);
      onCreated();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A série não foi criada.',
      });
    }
  };

  return (
    <Modal
      title="Nova série"
      subtitle="Uma série do SGS do Banco Central."
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Conferindo no Banco Central…' : 'Criar série'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          O número é conferido no Banco Central e o histórico desde 2021 entra na hora. Pode levar
          alguns segundos.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Código">
            <TextInput
              className="tnum"
              value={form.codigo}
              onChange={(event) => set('codigo', event.target.value)}
            />
          </Field>
          <Field label="Número no SGS">
            <TextInput
              className="tnum"
              inputMode="numeric"
              value={form.numero_sgs}
              onChange={(event) => set('numero_sgs', event.target.value)}
            />
          </Field>
        </div>
        <Field label="Nome">
          <TextInput value={form.nome} onChange={(event) => set('nome', event.target.value)} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Tipo">
            <Select value={form.tipo} onChange={(event) => set('tipo', event.target.value)}>
              {SERIES_TYPES.map((id) => (
                <option key={id} value={id}>
                  {SERIES_TYPE_LABELS[id]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Categoria">
            <Select
              value={form.categoria}
              onChange={(event) => set('categoria', event.target.value)}
            >
              {SERIES_CATEGORIES.map((id) => (
                <option key={id} value={id}>
                  {SERIES_CATEGORY_LABELS[id]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Unidade" hint="Ex.: % a.a., índice">
            <TextInput
              value={form.unidade}
              onChange={(event) => set('unidade', event.target.value)}
            />
          </Field>
        </div>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
