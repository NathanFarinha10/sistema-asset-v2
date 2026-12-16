'use client';

import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';

import type { FlowForm } from '../utils/capitalFlows';
import { todayIso } from '../utils/capitalFlows';

/** Os campos do lançamento, os mesmos para registrar e para corrigir. */
export function FlowFormFields({
  form,
  set,
  kind,
  classes,
  offeringRequired,
}: {
  form: FlowForm;
  set: <K extends keyof FlowForm>(key: K, value: FlowForm[K]) => void;
  kind: 'aporte' | 'resgate';
  classes: { id: string; nome: string }[];
  /** O fundo fechado capta em oferta: a oferta é obrigatória. */
  offeringRequired: boolean;
}) {
  return (
    <>
      <Field label="Subclasse">
        <Select value={form.classId} onChange={(event) => set('classId', event.target.value)}>
          {classes.length === 0 ? <option value="">Sem subclasse ativa</option> : null}
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Select>
      </Field>
      {offeringRequired ? (
        <Field
          label="Oferta"
          hint='Identifique a oferta, por exemplo "5ª emissão" ou "Oferta restrita 2026".'
        >
          <TextInput
            value={form.offering}
            onChange={(event) => set('offering', event.target.value)}
          />
        </Field>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label={kind === 'resgate' ? 'Data de solicitação' : 'Data de solicitação (opcional)'}
        >
          <DateInput
            value={form.requestDate}
            max={todayIso()}
            onChange={(event) => set('requestDate', event.target.value)}
          />
        </Field>
        <Field label="Data de liquidação">
          <DateInput
            value={form.settlementDate}
            min={form.requestDate || undefined}
            onChange={(event) => set('settlementDate', event.target.value)}
          />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Valor (R$)">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={form.amount}
            onChange={(event) => set('amount', event.target.value)}
          />
        </Field>
        <Field label="Cotas (opcional)">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={form.quotas}
            onChange={(event) => set('quotas', event.target.value)}
          />
        </Field>
      </div>
      <Field label="Identificação (opcional)">
        <TextInput
          maxLength={120}
          value={form.label}
          onChange={(event) => set('label', event.target.value)}
        />
      </Field>
      <Field label="Nota (opcional)">
        <TextArea value={form.note} onChange={(event) => set('note', event.target.value)} />
      </Field>
    </>
  );
}
