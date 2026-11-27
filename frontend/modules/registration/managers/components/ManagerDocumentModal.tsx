'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import { DOCUMENT_TYPES, documentFormSchema, type DocumentForm } from '../schemas/manager.schemas';
import { addManagerDocument } from '../services/manager.service';
import { DOCUMENT_TYPE_LABELS } from '../utils/managerLabels';

export interface ManagerDocumentModalProps {
  managerId: string;
  managerName: string;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}

/** Guarda um documento da gestora. O arquivo é obrigatório e fica guardado, nunca é apagado. */
export function ManagerDocumentModal({
  managerId,
  managerName,
  today,
  onClose,
  onSaved,
}: ManagerDocumentModalProps) {
  const [form, setForm] = useState<DocumentForm>({
    tipo: 'contrato_social',
    titulo: '',
    data_ref: today,
    validade: '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<DocumentForm>) => setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = documentFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    if (!file) {
      setState({ busy: false, error: 'Anexe o arquivo do documento.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await addManagerDocument(managerId, parsed.data, file);
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O documento não foi guardado.',
      });
    }
  };

  return (
    <Modal
      title="Anexar documento"
      subtitle={managerName}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Tipo">
            <Select
              value={form.tipo}
              onChange={(event) => {
                const tipo = DOCUMENT_TYPES.find((type) => type === event.target.value);
                if (tipo) set({ tipo });
              }}
            >
              {DOCUMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {DOCUMENT_TYPE_LABELS[type]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Data do documento">
            <DateInput
              value={form.data_ref}
              onChange={(event) => set({ data_ref: event.target.value })}
            />
          </Field>
        </div>
        <Field label="Título">
          <TextInput
            value={form.titulo}
            onChange={(event) => set({ titulo: event.target.value })}
          />
        </Field>
        <Field
          label="Validade"
          hint="Opcional: até quando o documento vale. Vencido ou a vencer vira pendência da gestora."
        >
          <DateInput
            value={form.validade}
            onChange={(event) => set({ validade: event.target.value })}
          />
        </Field>
        <Field label="Arquivo" hint="PDF, imagem ou Word, até 10 MB.">
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
            className="text-body-md text-ink file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-primary file:bg-canvas file:px-3 file:py-1 file:text-primary"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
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
