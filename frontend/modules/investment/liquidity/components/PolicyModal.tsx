'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { todayIso } from '@/shared/lib/urlContext';

import { savePolicy } from '../services/liquidity.service';
import { buildPolicyBody, initialPolicyForm, type PolicyForm } from '../utils/liquidity';

export interface PolicyModalProps {
  fundId: string;
  fundName: string;
  onClose: () => void;
  /** A política foi salva: o fundo recarrega. */
  onDone: () => void;
}

/** Define a política de caixa do fundo; a anterior continua no histórico. */
export function PolicyModal({ fundId, fundName, onClose, onDone }: PolicyModalProps) {
  const [form, setForm] = useState<PolicyForm>(() => initialPolicyForm(todayIso()));
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const set = <K extends keyof PolicyForm>(key: K, value: PolicyForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    const built = buildPolicyBody(fundId, form);
    if (!built.ok) {
      setState({ busy: false, error: built.message });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await savePolicy(built.body);
      onDone();
      onClose();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A política de caixa não foi salva.',
      });
    }
  };

  return (
    <Modal
      open
      title="Definir política de caixa"
      subtitle={fundName}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Salvando…' : 'Salvar política'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Caixa mínimo (% do PL)" hint="De 0 a 100.">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.minPct}
              onChange={(event) => set('minPct', event.target.value)}
            />
          </Field>
          <Field label="Caixa de hoje manual (R$, opcional)" hint="Vazio usa o caixa da carteira.">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.manualCash}
              onChange={(event) => set('manualCash', event.target.value)}
            />
          </Field>
        </div>

        <label className="flex items-center gap-2 text-body-md text-ink">
          <input
            type="checkbox"
            checked={form.considerPlan}
            onChange={(event) => set('considerPlan', event.target.checked)}
          />
          Considerar o plano de ação (entradas previstas)
        </label>

        <Field label="Nota" hint="De onde vem a política: comitê, regulamento ou decisão.">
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
