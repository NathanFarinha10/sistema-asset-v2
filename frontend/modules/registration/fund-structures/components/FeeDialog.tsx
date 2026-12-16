'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import {
  FEE_STEPS_MAX,
  feeFormSchema,
  type FeeForm,
  type FeeStepRow,
  type FeeType,
} from '../schemas/fundExtras.schemas';
import { addFee } from '../services/fund.service';
import { FEE_BASE_LABELS, FEE_BASES } from '../types/fund.types';
import { EMPTY_FEE_FORM, toFeePayload } from '../utils/feeForm';

export interface FeeDialogProps {
  fundId: string;
  fundName: string;
  /** Os tipos de taxa em uso (os inativos não se escolhem). */
  types: FeeType[];
  /** As subclasses vigentes, para a taxa de uma subclasse só. */
  classes: { id: string; nome: string }[];
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Registra uma taxa do fundo (ou de uma subclasse): o tipo, a taxa ao ano, sobre o quê incide, o mínimo
 * mensal e as condições dos primeiros meses, em degraus (por exemplo, 0,5% até o mês 6 e 1% até o
 * mês 12; depois vale a taxa normal). Para mudar uma taxa vigente, encerra-se a atual e registra-se
 * a nova.
 */
export function FeeDialog({ fundId, fundName, types, classes, onClose, onSaved }: FeeDialogProps) {
  const [form, setForm] = useState<FeeForm>({
    ...EMPTY_FEE_FORM,
    tipo_id: types[0]?.id ?? '',
  });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<FeeForm>) => setForm((current) => ({ ...current, ...change }));
  const setSteps = (change: (steps: FeeStepRow[]) => FeeStepRow[]) =>
    setForm((current) => ({ ...current, condicoes: change(current.condicoes) }));
  const addStep = () =>
    setSteps((steps) => [...steps, { ate_mes: '', taxa: '', minimo_mensal: '' }]);
  const setStep = (index: number, change: Partial<FeeStepRow>) =>
    setSteps((steps) => steps.map((step, i) => (i === index ? { ...step, ...change } : step)));
  const removeStep = (index: number) => setSteps((steps) => steps.filter((_, i) => i !== index));

  const submit = async () => {
    const parsed = feeFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await addFee(fundId, toFeePayload(parsed.data));
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A taxa não foi registrada.',
      });
    }
  };

  return (
    <Modal
      title="Nova taxa"
      subtitle={fundName}
      open
      onClose={onClose}
      className="max-w-2xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Registrar taxa'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Tipo de taxa">
            <Select value={form.tipo_id} onChange={(event) => set({ tipo_id: event.target.value })}>
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Vale para">
            <Select
              value={form.classe_id}
              onChange={(event) => set({ classe_id: event.target.value })}
            >
              <option value="">O fundo todo</option>
              {classes.map((klass) => (
                <option key={klass.id} value={klass.id}>
                  Subclasse: {klass.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Incide sobre">
            <Select
              value={form.base}
              onChange={(event) => {
                const base = FEE_BASES.find((item) => item === event.target.value);
                if (base) set({ base });
              }}
            >
              {FEE_BASES.map((base) => (
                <option key={base} value={base}>
                  {FEE_BASE_LABELS[base]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Vigente desde" hint="Em branco: hoje.">
            <DateInput
              value={form.desde}
              onChange={(event) => set({ desde: event.target.value })}
            />
          </Field>
          <Field label="Taxa, % ao ano" hint="Pode ficar em branco se houver só o mínimo.">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.taxa}
              onChange={(event) => set({ taxa: event.target.value })}
            />
          </Field>
          <Field label="Mínimo mensal, R$" hint="Quanto se cobra por mês, no mínimo.">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.minimo_mensal}
              onChange={(event) => set({ minimo_mensal: event.target.value })}
            />
          </Field>
        </div>

        <fieldset className="flex flex-col gap-4 rounded-md border border-hairline p-4">
          <legend className="px-1 text-body-md font-medium text-ink-heading">
            Condições dos primeiros meses
          </legend>
          <p className="text-caption text-ink-mute">
            Opcional. Cada degrau vale até um mês, contado do começo da taxa. Por exemplo: 0,5% ao
            ano até o mês 6 e 1% ao ano até o mês 12; depois vale a taxa acima.
          </p>
          {form.condicoes.map((step, index) => (
            <div
              key={index}
              role="group"
              aria-label={`Degrau ${index + 1}`}
              className="grid grid-cols-1 items-end gap-4 sm:grid-cols-[1fr_1fr_1fr_auto]"
            >
              <Field label="Até o mês">
                <TextInput
                  className="tnum"
                  inputMode="numeric"
                  value={step.ate_mes}
                  onChange={(event) => setStep(index, { ate_mes: event.target.value })}
                />
              </Field>
              <Field label="Taxa, % ao ano">
                <TextInput
                  className="tnum"
                  inputMode="decimal"
                  value={step.taxa}
                  onChange={(event) => setStep(index, { taxa: event.target.value })}
                />
              </Field>
              <Field label="Mínimo mensal, R$">
                <TextInput
                  className="tnum"
                  inputMode="decimal"
                  value={step.minimo_mensal}
                  onChange={(event) => setStep(index, { minimo_mensal: event.target.value })}
                />
              </Field>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remover degrau ${index + 1}`}
                onClick={() => removeStep(index)}
              >
                Remover
              </Button>
            </div>
          ))}
          {form.condicoes.length < FEE_STEPS_MAX ? (
            <div>
              <Button size="sm" variant="ghost" onClick={addStep}>
                {form.condicoes.length === 0 ? 'Adicionar condição inicial' : 'Adicionar degrau'}
              </Button>
            </div>
          ) : null}
        </fieldset>

        <Field label="Observações">
          <TextArea
            rows={2}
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
