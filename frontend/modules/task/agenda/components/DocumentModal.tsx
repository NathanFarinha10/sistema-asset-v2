'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import {
  newDocumentSchema,
  type AgendaOptions,
  type AgendaSubject,
  type NewDocumentForm,
} from '../schemas/agenda.schemas';
import { createDocument } from '../services/agenda.service';

export interface DocumentModalProps {
  options: AgendaOptions;
  /** Evidência de uma ocorrência: o sujeito é o do evento e não muda. */
  evidenceOf?: {
    occurrenceId: string;
    subject: AgendaSubject;
    label: string;
    suggestedType: string;
  };
  /** Sem sujeito decidido (Atividades › Agenda), pergunta o fundo; com ele, só guarda nele. */
  subject?: AgendaSubject | null;
  defaultFundId?: string | null;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Guarda um documento do fundo, da gestora ou do ativo. Ligado a uma ocorrência, ele é a
 * evidência do cumprimento. O arquivo é guardado pelo hash do conteúdo. No fundo, sem arquivo vale
 * o protocolo ou o resumo; na gestora e no ativo o arquivo é obrigatório.
 */
export function DocumentModal({
  options,
  evidenceOf,
  subject: lockedSubject,
  defaultFundId,
  today,
  onClose,
  onSaved,
}: DocumentModalProps) {
  const fixed = evidenceOf?.subject ?? lockedSubject ?? null;
  const [fundId, setFundId] = useState(defaultFundId ?? '');
  const subject: AgendaSubject | null = fixed ?? (fundId ? { kind: 'fundo', id: fundId } : null);
  const kind = subject?.kind ?? 'fundo';
  const [form, setForm] = useState<NewDocumentForm>({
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
  const types: { codigo: string; nome: string }[] =
    kind === 'gestora'
      ? options.tipos_documento_gestora
      : kind === 'ativo'
        ? options.tipos_documento_ativo
        : options.tipos_documento;
  // No fundo só o contrato tem vigência; na gestora e no ativo qualquer documento pode ter validade.
  const contract =
    kind === 'fundo' &&
    (options.tipos_documento.find((t) => t.codigo === form.tipo)?.contrato ?? false);
  const onlyExpiry = kind !== 'fundo';

  const submit = async () => {
    if (!subject) {
      setState({ busy: false, error: 'Escolha o fundo' });
      return;
    }
    const parsed = newDocumentSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    if (!file && (onlyExpiry || (!parsed.data.protocolo && !parsed.data.resumo))) {
      setState({
        busy: false,
        error: onlyExpiry
          ? 'Anexe o arquivo do documento.'
          : 'Anexe o arquivo ou informe o protocolo ou o resumo.',
      });
      return;
    }
    setState({ busy: true, error: null });
    try {
      const data = onlyExpiry
        ? { ...parsed.data, contraparte: '', vigencia_inicio: '', protocolo: '', resumo: '' }
        : contract
          ? parsed.data
          : { ...parsed.data, vigencia_inicio: '', vigencia_fim: '' };
      await createDocument(subject, data, file, evidenceOf?.occurrenceId ?? null);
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
        {fixed ? null : (
          <Field label="Fundo">
            <Select value={fundId} onChange={(event) => setFundId(event.target.value)}>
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
              {types.map((type) => (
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
        {onlyExpiry ? (
          <Field label="Validade" hint="Em branco, o documento não vence.">
            <DateInput
              value={form.vigencia_fim}
              onChange={(event) => set({ vigencia_fim: event.target.value })}
            />
          </Field>
        ) : null}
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
        <Field
          label="Arquivo"
          hint={
            onlyExpiry
              ? 'Obrigatório. PDF, imagem ou documento do Office, até 10 MB.'
              : 'PDF, imagem ou documento do Office, até 10 MB.'
          }
        >
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.pptx"
            className="text-body-md text-ink file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-primary file:bg-canvas file:px-3 file:py-1 file:text-primary"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </Field>
        {onlyExpiry ? null : (
          <>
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
          </>
        )}
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
