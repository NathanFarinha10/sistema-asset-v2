'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { PanelSection } from '@/shared/components/ui/FactList';
import { Field, TextInput } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { outsideNote } from '@/shared/utils/documentStanding';
import { formatDate } from '@/shared/utils/format';
import { formatFileSize, saveBlob } from '@/shared/utils/file';

import type { ManagerDetail, ManagerDocument } from '../schemas/manager.schemas';
import { downloadManagerDocument, withdrawManagerDocument } from '../services/manager.service';
import { DOCUMENT_TYPE_LABELS, VALIDITY_LABELS, label } from '../utils/managerLabels';

import { ErrorLine, errorText, instant, VALIDITY_TONES } from './managerUi';

function DocumentRow({
  doc,
  canEdit,
  onChanged,
}: {
  doc: ManagerDocument;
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
      saveBlob(await downloadManagerDocument(doc.id), doc.arquivo);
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
      await withdrawManagerDocument(doc.id, (reason ?? '').trim());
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
          <span className="ml-2 text-caption">{label(DOCUMENT_TYPE_LABELS, doc.tipo)}</span>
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
        {doc.validade ? ` · validade ${formatDate(doc.validade)}` : ''} · {doc.arquivo} (
        {formatFileSize(doc.tamanho)})
        {doc.validade_situacao && doc.validade_situacao !== 'sem_validade' ? (
          <Pill tone={VALIDITY_TONES[doc.validade_situacao] ?? 'neutral'}>
            {label(VALIDITY_LABELS, doc.validade_situacao)}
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
      <ErrorLine message={state.error} />
    </li>
  );
}

export function DocumentsTab({
  manager,
  canEdit,
  onAdd,
  onChanged,
}: {
  manager: ManagerDetail;
  canEdit: boolean;
  onAdd: () => void;
  onChanged: () => void;
}) {
  // O Cadastro mostra só o que vale hoje; o resto (versões anteriores, vencidos, retirados) está
  // no Histórico da Governança da gestora.
  const active = manager.documentos;
  const outside = outsideNote(manager.fora_de_vigencia);
  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Documentos">
        {active.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhum documento vigente.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {active.map((doc) => (
              <DocumentRow key={doc.id} doc={doc} canEdit={canEdit} onChanged={onChanged} />
            ))}
          </ul>
        )}
        {canEdit ? (
          <div>
            <Button size="sm" onClick={onAdd}>
              Anexar documento
            </Button>
          </div>
        ) : null}
      </PanelSection>
      <p className="text-caption text-ink-mute">
        Aqui só o que vale hoje.{outside ? ` Fora daqui: ${outside}.` : ''}
        {manager.gestora.cnpj ? (
          <>
            {' '}
            O histórico completo está em{' '}
            <Link
              href={`/operacao/gestoras/${manager.gestora.cnpj}/governanca/historico`}
              className="text-primary underline underline-offset-2"
            >
              Gestão › Gestoras › Governança › Histórico
            </Link>
            .
          </>
        ) : null}
      </p>
    </div>
  );
}
