'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import {
  newDocumentSchema,
  type AgendaOptions,
  type NewDocumentForm,
} from '../schemas/agenda.schemas';
import { createDocument } from '../services/agenda.service';

export interface DocumentModalProps {
  options: AgendaOptions;
  /** Evidência de uma ocorrência: o fundo é o da obrigação e não muda. */
  evidenceOf?: { occurrenceId: string; fundId: string; label: string; suggestedType: string };
  defaultFundId?: string | null;
  /** O fundo já está decidido (o documento é guardado na página do fundo): não pergunta. */
  fundLocked?: boolean;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Guarda um documento do fundo. Ligado a uma ocorrência, ele é a evidência do cumprimento.
 * O arquivo é guardado pelo hash do conteúdo; sem arquivo, vale o protocolo ou o resumo.
 */
export function DocumentModal({
  options,
  evidenceOf,
  defaultFundId,
  fundLocked = false,
  today,
  onClose,
  onSaved,
}: DocumentModalProps) {
  const [form, setForm] = useState<NewDocumentForm>({
    fundo_id: evidenceOf?.fundId ?? defaultFundId ?? '',
    tipo: evidenceOf?.suggestedType ?? '',
    titulo: '',
    data_ref: today,
    resumo: '',
    contraparte: '',
    vigencia_inicio: '',
    vigencia_fim: '',
    protocolo: '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<NewDocumentForm>) =>
    setForm((current) => ({ ...current, ...change }));
  const contract = options.tipos_documento.find((t) => t.codigo === form.tipo)?.contrato ?? false;

  const submit = async () => {
    const parsed = newDocumentSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    if (!file && !parsed.data.protocolo && !parsed.data.resumo) {
      setState({ busy: false, error: 'Anexe o arquivo ou informe o protocolo ou o resumo.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await createDocument(
        contract ? parsed.data : { ...parsed.data, vigencia_inicio: '', vigencia_fim: '' },
        file,
        evidenceOf?.occurrenceId ?? null
      );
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
      title={evidenceOf ? 'Anexar evidência' : 'Guardar documento'}
      subtitle={evidenceOf?.label}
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
        {evidenceOf || fundLocked ? null : (
          <Field label="Fundo">
            <Select
              value={form.fundo_id}
              onChange={(event) => set({ fundo_id: event.target.value })}
            >
              <option value="">Escolha o fundo</option>
              {options.fundos.map((fund) => (
                <option key={fund.id} value={fund.id}>
                  {fund.nome}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Tipo">
            <Select value={form.tipo} onChange={(event) => set({ tipo: event.target.value })}>
              <option value="">Escolha o tipo</option>
              {options.tipos_documento.map((type) => (
                <option key={type.codigo} value={type.codigo}>
                  {type.nome}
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
        {contract ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Contraparte">
              <TextInput
                value={form.contraparte}
                onChange={(event) => set({ contraparte: event.target.value })}
              />
            </Field>
            <Field label="Início da vigência">
              <DateInput
                value={form.vigencia_inicio}
                onChange={(event) => set({ vigencia_inicio: event.target.value })}
              />
            </Field>
            <Field label="Fim da vigência" hint="Em branco, prazo indeterminado.">
              <DateInput
                value={form.vigencia_fim}
                onChange={(event) => set({ vigencia_fim: event.target.value })}
              />
            </Field>
          </div>
        ) : null}
        <Field label="Arquivo" hint="PDF, imagem ou documento do Office, até 10 MB.">
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.pptx"
            className="text-body-md text-ink file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-primary file:bg-canvas file:px-3 file:py-1 file:text-primary"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </Field>
        <Field label="Protocolo" hint="Número do envio ao regulador ou ao administrador.">
          <TextInput
            className="tnum"
            value={form.protocolo}
            onChange={(event) => set({ protocolo: event.target.value })}
          />
        </Field>
        <Field label="Resumo">
          <TextArea
            rows={2}
            value={form.resumo}
            onChange={(event) => set({ resumo: event.target.value })}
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
