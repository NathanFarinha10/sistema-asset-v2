'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { PanelSection } from '@/shared/components/ui/FactList';
import { Field, TextInput } from '@/shared/components/ui/Field';
import { Pill, type PillTone } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { todayIso } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatFileSize, saveBlob } from '@/shared/utils/file';
import { formatDate } from '@/shared/utils/format';

import type { FundDocument } from '../schemas/fundExtras.schemas';
import {
  downloadFundDocument,
  listFundDocuments,
  withdrawFundDocument,
} from '../services/fund.service';
import { DOCUMENT_TYPE_LABELS, VALIDITY_LABELS } from '../types/fund.types';

import { FundDocumentModal } from './FundDocumentModal';

const loadDocuments = (key: string) => listFundDocuments(key.split('#')[0]);

const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const VALIDITY_TONES: Record<string, PillTone> = {
  vencido: 'overdue',
  a_vencer: 'gold',
  vigente: 'neutral',
  sem_validade: 'tag',
};

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function DocumentRow({
  doc,
  canEdit,
  onChanged,
}: {
  doc: FundDocument;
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
      saveBlob(await downloadFundDocument(doc.id), doc.arquivo ?? 'documento');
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
      await withdrawFundDocument(doc.id, (reason ?? '').trim());
      setState({ busy: false, error: null });
      setReason(null);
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
          <span className="ml-2 text-caption">{DOCUMENT_TYPE_LABELS[doc.tipo] ?? doc.tipo}</span>
        </div>
        {canEdit && !withdrawn ? (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" disabled={state.busy} onClick={() => void download()}>
              Baixar
            </Button>
            {reason !== null ? null : (
              <Button size="sm" variant="ghost" onClick={() => setReason('')}>
                Retirar
              </Button>
            )}
          </div>
        ) : null}
      </div>
      <span className="tnum flex flex-wrap items-center gap-2 text-caption text-ink-mute">
        Data {formatDate(doc.data_ref)}
        {doc.validade ? ` · validade ${formatDate(doc.validade)}` : ''}
        {doc.arquivo ? ` · ${doc.arquivo}` : ''}
        {doc.tamanho ? ` (${formatFileSize(doc.tamanho)})` : ''}
        {doc.validade_situacao && doc.validade_situacao !== 'sem_validade' ? (
          <Pill tone={VALIDITY_TONES[doc.validade_situacao] ?? 'neutral'}>
            {VALIDITY_LABELS[doc.validade_situacao]}
          </Pill>
        ) : null}
      </span>
      <span className="text-caption text-ink-mute">
        Guardado por {doc.enviado_por ?? 'sistema'} em{' '}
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

/**
 * A aba Documentos do fundo (27/11/2026, no lugar de Fontes): regulamento, contratos, atas,
 * comunicados, políticas e laudos, com validade. Vencido e a vencer ficam marcados. Retira-se com
 * motivo; nunca se apaga.
 */
export function FundDocumentsTab({
  fundId,
  fundName,
  canEdit,
}: {
  fundId: string;
  fundName: string;
  canEdit: boolean;
}) {
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const remote = useRemote(`${fundId}#${version}`, loadDocuments);
  const changed = () => setVersion((v) => v + 1);

  const docs = remote?.status === 'ready' ? remote.data : [];
  const active = docs.filter((d) => !d.retirado_em);
  const withdrawn = docs.filter((d) => d.retirado_em);

  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Documentos">
        {remote?.status === 'loading' ? <LoadingSkeleton variant="page" rows={3} /> : null}
        {remote?.status === 'error' ? (
          <ErrorState code={remote.code}>{remote.message}</ErrorState>
        ) : null}
        {remote?.status === 'ready' && active.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhum documento guardado.</p>
        ) : null}
        {active.length > 0 ? (
          <ul className="flex flex-col gap-4">
            {active.map((doc) => (
              <DocumentRow key={doc.id} doc={doc} canEdit={canEdit} onChanged={changed} />
            ))}
          </ul>
        ) : null}
        {canEdit ? (
          <div>
            <Button size="sm" onClick={() => setAdding(true)}>
              Anexar documento
            </Button>
          </div>
        ) : null}
      </PanelSection>
      {withdrawn.length > 0 ? (
        <PanelSection title="Retirados">
          <ul className="flex flex-col gap-4">
            {withdrawn.map((doc) => (
              <DocumentRow key={doc.id} doc={doc} canEdit={false} onChanged={changed} />
            ))}
          </ul>
        </PanelSection>
      ) : null}
      {adding ? (
        <FundDocumentModal
          fundId={fundId}
          fundName={fundName}
          today={todayIso()}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            changed();
          }}
        />
      ) : null}
    </div>
  );
}
