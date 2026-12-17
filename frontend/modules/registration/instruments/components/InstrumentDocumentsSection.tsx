'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { outsideNote } from '@/shared/utils/documentStanding';
import { formatDate } from '@/shared/utils/format';

import {
  documentFormSchema,
  INSTRUMENT_DOCUMENT_TYPE_LABELS,
  INSTRUMENT_DOCUMENT_TYPES,
  type DocumentForm,
  type InstrumentDocument,
} from '../schemas/profile.schemas';
import {
  addInstrumentDocument,
  downloadInstrumentDocument,
  listInstrumentDocuments,
  withdrawInstrumentDocument,
} from '../services/instrument.service';

const loadDocuments = (key: string) => listInstrumentDocuments(key.split('#')[0]);

const formatSize = (bytes: number) =>
  bytes >= 1_048_576
    ? `${(bytes / 1_048_576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('pt-BR')} KB`;

const instant = (iso: string) => new Date(iso).toLocaleString('pt-BR');

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

/** Baixa o arquivo pela API (com o cookie) e entrega ao navegador. */
async function saveFile(id: string, name: string) {
  const blob = await downloadInstrumentDocument(id);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function DocumentRow({
  doc,
  canEdit,
  onChanged,
}: {
  doc: InstrumentDocument;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [reason, setReason] = useState<string | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const withdrawn = Boolean(doc.retirado_em);
  const download = async () => {
    setState({ busy: true, error: null });
    try {
      await saveFile(doc.id, doc.arquivo);
      setState({ busy: false, error: null });
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'O arquivo não foi baixado.') });
    }
  };
  const withdraw = async () => {
    if ((reason ?? '').trim().length < 5) {
      setState({ busy: false, error: 'Explique o motivo, com ao menos 5 caracteres.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await withdrawInstrumentDocument(doc.id, (reason ?? '').trim());
      setReason(null);
      setState({ busy: false, error: null });
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'O documento não foi retirado.') });
    }
  };
  return (
    <li className="flex flex-col gap-1 border-l-2 border-hairline pl-3">
      <div className="flex items-start justify-between gap-3">
        <div className={withdrawn ? 'text-ink-mute line-through' : 'text-ink'}>
          <span className="text-body-md">{doc.titulo}</span>
          <span className="ml-2 text-caption">{doc.tipo_nome}</span>
        </div>
        <div className="flex gap-1">
          {withdrawn ? null : (
            <Button size="sm" variant="ghost" disabled={state.busy} onClick={() => void download()}>
              Baixar
            </Button>
          )}
          {canEdit && !withdrawn && reason === null ? (
            <Button size="sm" variant="ghost" onClick={() => setReason('')}>
              Retirar
            </Button>
          ) : null}
        </div>
      </div>
      <span className="tnum text-caption text-ink-mute">
        Data {formatDate(doc.data_ref)}
        {doc.validade ? ` · validade ${formatDate(doc.validade)}` : ''} · {doc.arquivo} (
        {formatSize(doc.tamanho)})
      </span>
      <span className="text-caption text-ink-mute">
        Enviado por {doc.enviado_por ?? 'sistema'} em{' '}
        <span className="tnum">{instant(doc.enviado_em)}</span>
      </span>
      {withdrawn ? (
        <span className="text-caption text-overdue">
          Retirado por {doc.retirado_por ?? 'sistema'} em{' '}
          <span className="tnum">{instant(doc.retirado_em ?? '')}</span>
          {doc.motivo_retirada ? `: ${doc.motivo_retirada}` : ''}
        </span>
      ) : null}
      {reason !== null ? (
        <div className="flex flex-col gap-2 pt-1">
          <Field
            label="Motivo da retirada"
            hint="O arquivo continua guardado; ele só deixa de valer."
          >
            <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={state.busy}
              onClick={() => void withdraw()}
            >
              Confirmar retirada
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReason(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-caption text-destructive">
          {state.error}
        </p>
      ) : null}
    </li>
  );
}

function DocumentModal({
  instrumentId,
  instrumentName,
  onClose,
  onSaved,
}: {
  instrumentId: string;
  instrumentName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState<DocumentForm>({
    tipo: 'termo_securitizacao',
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
      await addInstrumentDocument(instrumentId, parsed.data, file);
      onSaved();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'O documento não foi guardado.') });
    }
  };
  return (
    <Modal
      title="Anexar documento"
      subtitle={instrumentName}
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
                const tipo = INSTRUMENT_DOCUMENT_TYPES.find((type) => type === event.target.value);
                if (tipo) set({ tipo });
              }}
            >
              {INSTRUMENT_DOCUMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {INSTRUMENT_DOCUMENT_TYPE_LABELS[type]}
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
        <Field label="Validade" hint="Opcional: até quando o documento vale.">
          <DateInput
            value={form.validade}
            onChange={(event) => set({ validade: event.target.value })}
          />
        </Field>
        <Field label="Arquivo" hint="PDF, imagem, Word ou Excel, até 20 MB.">
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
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

/**
 * Aba Documentos da ficha do instrumento (pedido do usuário de 16/11/2026): termo de
 * securitização, escrituras, contratos, laudos, rating. Só o que vale hoje (17/12/2026): a versão
 * mais nova de cada tipo, dentro da validade. Versões anteriores, atas e relatórios (fatos),
 * vencidos e retirados ficam no Histórico da Governança do ativo.
 */
export function InstrumentDocumentsSection({
  instrumentId,
  instrumentName,
  canEdit,
  emptyHint = 'Termo de securitização, escrituras, contratos de garantia, laudos e relatórios de rating ficam aqui.',
}: {
  instrumentId: string;
  instrumentName: string;
  canEdit: boolean;
  /** O que ficaria aqui, para a lista vazia; muda conforme o tipo do instrumento. */
  emptyHint?: string;
}) {
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const remote = useRemote(`${instrumentId}#${version}`, loadDocuments);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={3} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const docs = remote.data.documentos;
  const outside = outsideNote(remote.data.fora_de_vigencia);
  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <div>
          <Button size="sm" onClick={() => setAdding(true)}>
            Anexar documento
          </Button>
        </div>
      ) : null}
      {docs.length === 0 ? (
        <EmptyState title="Nenhum documento vigente">{emptyHint}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-4">
          {docs.map((doc) => (
            <DocumentRow
              key={doc.id}
              doc={doc}
              canEdit={canEdit}
              onChanged={() => setVersion((v) => v + 1)}
            />
          ))}
        </ul>
      )}
      <p className="text-caption text-ink-mute">
        Aqui só o que vale hoje.{outside ? ` Fora daqui: ${outside}.` : ''} O histórico completo
        está em{' '}
        <Link
          href={`/operacao/ativos/${instrumentId}/governanca/historico`}
          className="text-primary underline underline-offset-2"
        >
          Gestão › Ativos › Governança › Histórico
        </Link>
        .
      </p>
      {adding ? (
        <DocumentModal
          instrumentId={instrumentId}
          instrumentName={instrumentName}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
    </div>
  );
}
