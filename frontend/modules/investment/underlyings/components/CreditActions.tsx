'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';

import {
  correctField,
  registerStage,
  releaseCorrection,
  reverseStage,
} from '../services/credit.service';
import {
  CORRECTED_FIELD_KINDS,
  CORRECTED_FIELD_LABELS,
  EXECUTION_STAGE_OPTIONS,
  fieldLabel,
  parseDecimal,
} from '../utils/creditView';

import { ActionModal, requireReason } from '@/shared/components/ui/ActionModal';

const todayIso = () => new Date().toISOString().slice(0, 10);

/** Registrar a entrada da CCI numa etapa da execução 9.514. */
export function StageButton({
  creditId,
  current,
  onChanged,
}: {
  creditId: string;
  current: string | null;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState('');
  const [date, setDate] = useState(todayIso);
  const [note, setNote] = useState('');

  const submit = async () => {
    if (!stage) throw new Error('Escolha a etapa.');
    if (!date) throw new Error('Informe a data em que a CCI entrou na etapa.');
    await registerStage(creditId, { etapa: stage, data: date, nota: note.trim() || null });
  };

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Registrar etapa
      </Button>
      {open ? (
        <ActionModal
          title="Registrar etapa da execução"
          subtitle="A etapa atual é o último marco. O marco errado se estorna; nada se apaga."
          submitLabel="Registrar"
          onSubmit={submit}
          onDone={onChanged}
          onClose={() => setOpen(false)}
        >
          <Field label="Etapa">
            <Select value={stage} onChange={(event) => setStage(event.target.value)}>
              <option value="">Escolha a etapa…</option>
              {EXECUTION_STAGE_OPTIONS.filter((option) => option.id !== current).map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Data de entrada na etapa" hint="Não pode ser futura.">
            <DateInput value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Nota (opcional)" hint="Andamento, número do processo, quem acompanha.">
            <TextArea value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
        </ActionModal>
      ) : null}
    </>
  );
}

/** Estornar um marco da execução: ele deixa de valer, com o motivo; o anterior volta a ser o atual. */
export function ReverseStageButton({
  creditId,
  eventId,
  label,
  onChanged,
}: {
  creditId: string;
  eventId: string;
  label: string;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Estornar o marco ${label}`}
        onClick={() => setOpen(true)}
      >
        Estornar
      </Button>
      {open ? (
        <ActionModal
          title={`Estornar o marco "${label}"`}
          subtitle="O marco continua no histórico, marcado como estornado."
          submitLabel="Estornar"
          onSubmit={async () => reverseStage(creditId, eventId, requireReason(reason))}
          onDone={onChanged}
          onClose={() => setOpen(false)}
        >
          <Field label="Motivo" hint="Por que o marco está errado. Pelo menos 5 caracteres.">
            <TextArea value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
        </ActionModal>
      ) : null}
    </>
  );
}

/** Fixar o valor de um campo da servicer (a correção vale até ser solta). */
export function CorrectionButton({
  creditId,
  onChanged,
}: {
  creditId: string;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [field, setField] = useState('');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const kind = CORRECTED_FIELD_KINDS[field] ?? 'text';

  const submit = async () => {
    if (!field) throw new Error('Escolha o campo.');
    let body: number | string;
    if (kind === 'number') {
      const parsed = parseDecimal(value);
      if (parsed === null) throw new Error('Informe um número (aceita vírgula decimal).');
      body = parsed;
    } else {
      if (!value.trim()) throw new Error('Informe o valor.');
      body = value.trim();
    }
    await correctField(creditId, { campo: field, valor: body, motivo: requireReason(reason) });
  };

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Corrigir campo
      </Button>
      {open ? (
        <ActionModal
          title="Corrigir um campo da servicer"
          subtitle="O valor fixado vale sobre o da servicer até ser solto; se a servicer discordar, abre-se uma pendência."
          submitLabel="Fixar valor"
          onSubmit={submit}
          onDone={onChanged}
          onClose={() => setOpen(false)}
        >
          <Field label="Campo">
            <Select
              value={field}
              onChange={(event) => {
                setField(event.target.value);
                setValue('');
              }}
            >
              <option value="">Escolha o campo…</option>
              {Object.entries(CORRECTED_FIELD_LABELS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Valor fixado"
            hint={field === 'vehicle' ? 'O nome de um veículo do cadastro de veículos.' : undefined}
          >
            {kind === 'date' ? (
              <DateInput value={value} onChange={(event) => setValue(event.target.value)} />
            ) : (
              <TextInput
                className={kind === 'number' ? 'tnum' : undefined}
                inputMode={kind === 'number' ? 'decimal' : 'text'}
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
            )}
          </Field>
          <Field
            label="Motivo"
            hint="Por que o valor da servicer não serve. Pelo menos 5 caracteres."
          >
            <TextArea value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
        </ActionModal>
      ) : null}
    </>
  );
}

/** Soltar uma correção: o valor da servicer volta a valer (a linha fica no histórico). */
export function ReleaseButton({
  creditId,
  field,
  onChanged,
}: {
  creditId: string;
  field: string;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Soltar a correção de ${fieldLabel(field)}`}
        onClick={() => setOpen(true)}
      >
        Soltar
      </Button>
      {open ? (
        <ActionModal
          title={`Soltar a correção de ${fieldLabel(field)}`}
          subtitle="O valor da servicer volta a valer. A correção fica no histórico."
          submitLabel="Soltar"
          onSubmit={async () => releaseCorrection(creditId, field)}
          onDone={onChanged}
          onClose={() => setOpen(false)}
        >
          <p className="text-body-md text-ink-secondary">
            Confirma soltar a correção de <strong>{fieldLabel(field)}</strong>? O rating e a
            provisão são recalculados com o valor da servicer.
          </p>
        </ActionModal>
      ) : null}
    </>
  );
}
