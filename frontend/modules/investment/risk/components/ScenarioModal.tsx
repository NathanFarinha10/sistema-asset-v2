'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { todayIso } from '@/shared/lib/urlContext';

import type { Option } from '../schemas/risk.schemas';
import { createScenario } from '../services/risk.service';
import { buildScenarioBody, initialScenarioForm, type ScenarioForm } from '../utils/risk';

export interface ScenarioModalProps {
  categories: Option[];
  onClose: () => void;
  /** O cenário foi salvo: a aba recarrega. */
  onDone: () => void;
}

/** Cadastra um cenário: um choque em % do valor por categoria; vazio é "sem choque". */
export function ScenarioModal({ categories, onClose, onDone }: ScenarioModalProps) {
  const [form, setForm] = useState<ScenarioForm>(() => initialScenarioForm(todayIso()));
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const set = <K extends keyof ScenarioForm>(key: K, value: ScenarioForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const setShock = (id: string, value: string) =>
    setForm((current) => ({ ...current, shocks: { ...current.shocks, [id]: value } }));

  const submit = async () => {
    const built = buildScenarioBody(form, categories);
    if (!built.ok) {
      setState({ busy: false, error: built.message });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await createScenario(built.body);
      onDone();
      onClose();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O cenário não foi salvo.',
      });
    }
  };

  return (
    <Modal
      open
      title="Novo cenário de stress"
      subtitle="Informe o choque de ao menos uma categoria."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Salvando…' : 'Salvar cenário'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Nome">
          <TextInput value={form.name} onChange={(event) => set('name', event.target.value)} />
        </Field>
        <Field label="Descrição" hint="O que o cenário representa e de onde vêm os números.">
          <TextArea
            value={form.description}
            onChange={(event) => set('description', event.target.value)}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Dono" hint="Quem responde pelos números do cenário.">
            <TextInput value={form.owner} onChange={(event) => set('owner', event.target.value)} />
          </Field>
          <Field label="Vigente desde">
            <DateInput value={form.since} onChange={(event) => set('since', event.target.value)} />
          </Field>
        </div>

        <fieldset className="flex flex-col gap-3">
          <legend className="text-body-md font-medium text-ink-secondary">
            Choque por categoria, em % do valor
          </legend>
          <p className="text-caption text-ink-mute">
            −30 faz a categoria cair 30%. Vazio deixa a categoria parada. Vai de −100 a 1.000.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {categories.map((category) => (
              <Field key={category.id} label={`Choque de ${category.nome} (%)`}>
                <TextInput
                  className="tnum"
                  inputMode="decimal"
                  value={form.shocks[category.id] ?? ''}
                  onChange={(event) => setShock(category.id, event.target.value)}
                />
              </Field>
            ))}
          </div>
        </fieldset>

        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
