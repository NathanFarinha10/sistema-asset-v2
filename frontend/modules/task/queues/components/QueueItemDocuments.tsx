'use client';

import { Paperclip } from 'lucide-react';
import { useRef, useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextInput } from '@/shared/components/ui/Field';
import { PanelSection } from '@/shared/components/ui/FactList';
import { formatFileSize, saveBlob } from '@/shared/utils/file';

import type { TaskDocument } from '../schemas/queue.schemas';
import { attachDocument, downloadDocument, withdrawDocument } from '../services/queue.service';

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt';

const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  });

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export interface QueueItemDocumentsProps {
  itemId: string;
  documents: TaskDocument[];
  /** Algo mudou (anexou ou retirou): a tarefa recarrega. */
  onChanged: () => void;
}

/**
 * Os documentos da tarefa (27/11/2026), de qualquer origem e em qualquer situação: anexar,
 * baixar e retirar com motivo. O retirado não se apaga: sai da lista principal e fica listado, com
 * quem retirou e por quê. Quem pode é a API que confere; a tela mostra o motivo da recusa.
 */
export function QueueItemDocuments({ itemId, documents, onChanged }: QueueItemDocumentsProps) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const [withdrawing, setWithdrawing] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const active = documents.filter((doc) => !doc.retirado_em);
  const withdrawn = documents.filter((doc) => doc.retirado_em);

  const run = async (action: () => Promise<void>, fallback: string) => {
    setState({ busy: true, error: null });
    try {
      await action();
      setState({ busy: false, error: null });
    } catch (error) {
      setState({ busy: false, error: errorText(error, fallback) });
    }
  };

  const upload = (file: File) =>
    run(async () => {
      await attachDocument(itemId, file);
      onChanged();
    }, 'O documento não foi anexado.');

  const download = (doc: TaskDocument) =>
    run(
      async () => saveBlob(await downloadDocument(doc.id), doc.arquivo),
      'O arquivo não foi baixado.'
    );

  const confirmWithdraw = (doc: TaskDocument) => {
    if (reason.trim().length < 5) {
      setState({ busy: false, error: 'Explique o motivo, com ao menos 5 caracteres.' });
      return;
    }
    void run(async () => {
      await withdrawDocument(doc.id, reason.trim());
      setWithdrawing(null);
      setReason('');
      onChanged();
    }, 'O documento não foi retirado.');
  };

  return (
    <PanelSection title={active.length > 0 ? `Documentos (${active.length})` : 'Documentos'}>
      <div className="flex flex-col gap-1">
        <div>
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            className="hidden"
            aria-label="Escolher o arquivo do documento"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void upload(file);
            }}
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={state.busy}
            onClick={() => input.current?.click()}
          >
            {state.busy ? 'Enviando…' : 'Anexar documento'}
          </Button>
        </div>
        <p className="text-caption text-ink-mute">
          PDF, imagem, Word, Excel, PowerPoint, CSV ou texto, até 20 MB.
        </p>
      </div>

      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}

      {active.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhum documento anexado.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {active.map((doc) => (
            <li key={doc.id} className="flex flex-col gap-1">
              <div className="flex items-start justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-body-md text-ink">
                  <Paperclip size={14} aria-hidden className="shrink-0 text-ink-mute" />
                  <span className="truncate" title={doc.arquivo}>
                    {doc.arquivo}
                  </span>
                </span>
                <span className="flex shrink-0 gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={state.busy}
                    onClick={() => void download(doc)}
                  >
                    Baixar
                  </Button>
                  {withdrawing === doc.id ? null : (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={state.busy}
                      onClick={() => {
                        setWithdrawing(doc.id);
                        setReason('');
                        setState({ busy: false, error: null });
                      }}
                    >
                      Retirar
                    </Button>
                  )}
                </span>
              </div>
              <span className="tnum text-caption text-ink-mute">
                {formatFileSize(doc.tamanho)} · {doc.enviado_por ?? 'sistema'} ·{' '}
                {instant(doc.enviado_em)}
              </span>
              {withdrawing === doc.id ? (
                <div className="flex flex-col gap-2 pt-1">
                  <Field
                    label="Motivo da retirada"
                    hint="O arquivo continua guardado; ele só deixa de valer na tarefa."
                  >
                    <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
                  </Field>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={state.busy}
                      onClick={() => confirmWithdraw(doc)}
                    >
                      Confirmar retirada
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setWithdrawing(null);
                        setState({ busy: false, error: null });
                      }}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {withdrawn.length > 0 ? (
        <details className="text-caption text-ink-mute">
          <summary className="w-fit cursor-pointer">Retirados ({withdrawn.length})</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {withdrawn.map((doc) => (
              <li key={doc.id} className="flex flex-col gap-0.5">
                <span className="line-through">{doc.arquivo}</span>
                <span>
                  Retirado por {doc.retirado_por ?? 'sistema'} em{' '}
                  <span className="tnum">{instant(doc.retirado_em ?? '')}</span>
                  {doc.motivo_retirada ? `: ${doc.motivo_retirada}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </PanelSection>
  );
}
