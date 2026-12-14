'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

export interface SaveScenarioForm {
  name: string;
  note: string;
  asNew: boolean;
}

export interface SaveScenarioModalProps {
  /** O cenário aberto no editor, se houver: dá a opção de salvar por cima. */
  opened: { id: string; nome: string; nota: string | null } | null;
  busy: boolean;
  error: string | null;
  onSubmit: (form: SaveScenarioForm) => void;
  onClose: () => void;
}

/** Nome (3 a 120) e nota (até 500). Montado só quando aberto, para começar do cenário atual. */
export function SaveScenarioModal({
  opened,
  busy,
  error,
  onSubmit,
  onClose,
}: SaveScenarioModalProps) {
  const [name, setName] = useState(opened?.nome ?? '');
  const [note, setNote] = useState(opened?.nota ?? '');
  const [asNew, setAsNew] = useState(false);
  const nameLength = name.trim().length;
  const valid = nameLength >= 3 && nameLength <= 120 && note.trim().length <= 500;

  return (
    <Modal
      open
      title="Salvar cenário"
      subtitle="Guarda as operações e os fluxos do editor. Nada vai para a carteira."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="secondary"
            disabled={!valid || busy}
            onClick={() => onSubmit({ name, note, asNew: opened === null || asNew })}
          >
            {busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {opened ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-body-md font-medium text-ink-secondary">Onde salvar</legend>
            <label className="flex items-center gap-2 text-body-md text-ink">
              <input
                type="radio"
                name="destino"
                checked={!asNew}
                onChange={() => setAsNew(false)}
              />
              Por cima do cenário aberto
            </label>
            <label className="flex items-center gap-2 text-body-md text-ink">
              <input type="radio" name="destino" checked={asNew} onChange={() => setAsNew(true)} />
              Como cenário novo
            </label>
          </fieldset>
        ) : null}
        <Field
          label="Nome do cenário"
          hint="De 3 a 120 caracteres."
          error={name && nameLength < 3 ? 'O nome tem de ter ao menos 3 caracteres.' : undefined}
        >
          <TextInput
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Nota" hint="Opcional, até 500 caracteres.">
          <TextArea
            rows={3}
            value={note}
            maxLength={500}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        {error ? (
          <p role="alert" className="text-body-md text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export interface ArchiveScenarioModalProps {
  name: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

export function ArchiveScenarioModal({
  name,
  busy,
  error,
  onConfirm,
  onClose,
}: ArchiveScenarioModalProps) {
  return (
    <Modal
      open
      title="Arquivar cenário"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="destructive" disabled={busy} onClick={onConfirm}>
            {busy ? 'Arquivando…' : 'Arquivar'}
          </Button>
        </>
      }
    >
      <p className="text-body-md text-ink">
        O cenário “{name}” sai da lista de cenários salvos. As operações que estão no editor
        continuam na tela.
      </p>
      {error ? (
        <p role="alert" className="mt-3 text-body-md text-destructive">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
