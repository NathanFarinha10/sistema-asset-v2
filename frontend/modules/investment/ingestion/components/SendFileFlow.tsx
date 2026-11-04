'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { PanelSection } from '@/shared/components/ui/FactList';
import { Field } from '@/shared/components/ui/Field';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { formatCnpj, formatDate, formatNumber } from '@/shared/utils/format';

import type { Finding, Preview, SendResult, SummaryPosition } from '../schemas/ingestion.schemas';
import { previewFile, sendFile } from '../services/ingestion.service';
import { CLASS_MATCH_LABELS, label } from '../types/ingestion.types';
import { formatBytes } from '../utils/ingestionQuery';

import { FindingList } from './FindingList';

const STEPS = ['Arquivo', 'Prévia', 'Resultado'];

type FlowState =
  | { step: 'choose'; file: File | null; error: string | null }
  | { step: 'reading'; file: File }
  | { step: 'preview'; file: File; preview: Preview; error: string | null }
  | { step: 'sending'; file: File; preview: Preview }
  | { step: 'done'; result: SendResult };

const message = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function PositionsSummary({
  positions,
  fileFindings,
}: {
  positions: SummaryPosition[];
  fileFindings: Finding[];
}) {
  return (
    <div className="flex flex-col gap-6">
      {positions.length > 0 ? (
        <DataTable
          caption="Carteiras lidas no arquivo"
          rows={positions}
          getRowKey={(row) => String(row.indice)}
          density="dense"
          columns={[
            {
              key: 'fundo',
              header: 'Fundo e dia',
              render: (row) => (
                <span className="flex flex-col whitespace-nowrap">
                  <span className="tnum">{formatCnpj(row.fundo_cnpj)}</span>
                  <span className="tnum text-caption text-ink-mute">
                    {row.isin_header ?? 'sem ISIN'} · {formatDate(row.data)}
                  </span>
                </span>
              ),
            },
            {
              key: 'classe',
              header: 'Classe',
              render: (row) => label(CLASS_MATCH_LABELS, row.classe_casada_por),
            },
            {
              key: 'situacao',
              header: 'Situação',
              render: (row) => (
                <span className="flex flex-col">
                  {row.situacao === 'pendente' ? (
                    <span className="text-overdue">Pendente</span>
                  ) : (
                    <span className="text-success">Publicada</span>
                  )}
                  {row.concilia ? (
                    <span className="text-caption text-ink-mute">concilia</span>
                  ) : (
                    <span className="text-caption text-overdue">não concilia</span>
                  )}
                </span>
              ),
            },
            {
              key: 'linhas',
              header: 'Linhas',
              numeric: true,
              render: (row) => formatNumber(row.linhas),
            },
          ]}
        />
      ) : null}
      {fileFindings.length > 0 ? (
        <PanelSection title="Achados do arquivo">
          <FindingList findings={fileFindings} />
        </PanelSection>
      ) : null}
      {positions
        .filter((position) => position.achados.length > 0)
        .map((position) => (
          <PanelSection
            key={position.indice}
            title={`Achados · ${formatCnpj(position.fundo_cnpj)} · ${formatDate(position.data)}`}
          >
            <FindingList findings={position.achados} />
          </PanelSection>
        ))}
    </div>
  );
}

export interface SendFileFlowProps {
  open: boolean;
  onClose: () => void;
  /** Abre o arquivo recebido (o novo, ou o que já existia com o mesmo conteúdo). */
  onOpenFile: (fileId: string) => void;
  /** Algo foi gravado: a lista precisa recarregar. */
  onSent: () => void;
}

/**
 * Fluxo "Enviar arquivo" (arquitetura de páginas › Fluxos guiados): fonte e arquivo → prévia
 * do que o leitor leu e casou → confirmar. A prévia não grava nada; só a confirmação guarda o
 * bruto e grava a carteira. O mesmo conteúdo, mesmo renomeado, não é lido de novo.
 */
export function SendFileFlow({ open, onClose, onOpenFile, onSent }: SendFileFlowProps) {
  const [state, setState] = useState<FlowState>({ step: 'choose', file: null, error: null });

  if (!open) return null;

  const close = () => {
    setState({ step: 'choose', file: null, error: null });
    onClose();
  };

  const read = async (file: File) => {
    setState({ step: 'reading', file });
    try {
      setState({ step: 'preview', file, preview: await previewFile(file), error: null });
    } catch (error) {
      setState({ step: 'choose', file, error: message(error, 'Não foi possível ler o arquivo.') });
    }
  };

  const confirm = async (file: File, preview: Preview) => {
    setState({ step: 'sending', file, preview });
    try {
      const result = await sendFile(file);
      setState({ step: 'done', result });
      onSent();
    } catch (error) {
      setState({
        step: 'preview',
        file,
        preview,
        error: message(error, 'Não foi possível enviar o arquivo.'),
      });
    }
  };

  const currentStep =
    state.step === 'done' ? 2 : state.step === 'choose' || state.step === 'reading' ? 0 : 1;

  let body: React.ReactNode = null;
  let footer: React.ReactNode = null;

  if (state.step === 'choose' || state.step === 'reading') {
    const file = state.file;
    body = (
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-secondary">
          Fonte: <span className="text-ink">XML ANBIMA do administrador (leiaute 4.01)</span>. O
          arquivo vai como chegou, sem renomear: o nome não é prova de nada, o conteúdo é.
        </p>
        <Field
          label="Arquivo XML"
          hint="Até 25 MB. Nada é gravado antes da confirmação."
          error={state.step === 'choose' && state.error ? state.error : undefined}
        >
          <input
            type="file"
            accept=".xml,application/xml,text/xml"
            className="block w-full text-body-md text-ink file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-primary file:bg-canvas file:px-3 file:py-1 file:text-button-sm file:text-primary"
            onChange={(event) =>
              setState({ step: 'choose', file: event.target.files?.[0] ?? null, error: null })
            }
            disabled={state.step === 'reading'}
          />
        </Field>
        {file ? (
          <p className="tnum text-caption text-ink-mute">
            {file.name} · {formatBytes(file.size)}
          </p>
        ) : null}
      </div>
    );
    footer = (
      <Button
        variant="primary"
        disabled={!file || state.step === 'reading'}
        onClick={() => file && read(file)}
      >
        {state.step === 'reading' ? 'Lendo…' : 'Ler o arquivo'}
      </Button>
    );
  }

  if (state.step === 'preview' || state.step === 'sending') {
    const { preview, file } = state;
    body = (
      <div className="flex flex-col gap-6">
        <p className="tnum text-caption text-ink-mute">
          {preview.nome} · {formatBytes(preview.tamanho_bytes)}
          {preview.gerador ? ` · ${preview.gerador}` : ''}
        </p>
        {preview.ja_recebido ? (
          <p
            role="status"
            className="rounded-lg bg-primary-subdued px-4 py-3 text-body-md text-ink"
          >
            Este conteúdo já foi recebido, como “{preview.ja_recebido.nome}”. Confirmar não lê de
            novo; para ler com o cadastro de agora, use Reprocessar no arquivo recebido.
          </p>
        ) : null}
        {preview.situacao === 'recusado' ? (
          <p className="text-body-md text-ink-secondary">
            O leitor não aceita este arquivo. Se confirmar, o bruto fica guardado e a recusa vira
            pendência do backoffice, para reprocessar quando o leitor for atualizado.
          </p>
        ) : null}
        <PositionsSummary positions={preview.carteiras} fileFindings={preview.achados_do_arquivo} />
        {state.step === 'preview' && state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    );
    footer = preview.ja_recebido ? (
      <>
        <Button
          variant="ghost"
          onClick={() => setState({ step: 'choose', file: null, error: null })}
        >
          Escolher outro
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            const id = preview.ja_recebido?.arquivo_id;
            close();
            if (id) onOpenFile(id);
          }}
        >
          Abrir o arquivo recebido
        </Button>
      </>
    ) : (
      <>
        <Button
          variant="ghost"
          disabled={state.step === 'sending'}
          onClick={() => setState({ step: 'choose', file: null, error: null })}
        >
          Escolher outro
        </Button>
        <Button
          variant="primary"
          disabled={state.step === 'sending'}
          onClick={() => confirm(file, preview)}
        >
          {state.step === 'sending' ? 'Enviando…' : 'Confirmar envio'}
        </Button>
      </>
    );
  }

  if (state.step === 'done') {
    const { result } = state;
    body = (
      <div className="flex flex-col gap-6">
        <p role="status" className="text-body-md text-ink">
          {result.situacao_da_execucao === 'recusada'
            ? 'Arquivo guardado. O leitor recusou o conteúdo; a recusa ficou registrada para o backoffice.'
            : `Arquivo guardado e lido: ${formatNumber(result.carteiras.length)} carteira(s) gravada(s).`}
          {result.versoes_substituidas > 0
            ? ` ${formatNumber(result.versoes_substituidas)} versão(ões) anterior(es) do mesmo dia continuam guardadas.`
            : ''}
        </p>
        <PositionsSummary positions={result.carteiras} fileFindings={result.achados_do_arquivo} />
      </div>
    );
    footer = (
      <>
        <Button
          variant="ghost"
          onClick={() => setState({ step: 'choose', file: null, error: null })}
        >
          Enviar outro
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            close();
            onOpenFile(result.arquivo_id);
          }}
        >
          Abrir o arquivo
        </Button>
      </>
    );
  }

  return (
    <SidePanel
      title="Enviar arquivo"
      open
      onClose={close}
      steps={STEPS}
      currentStep={currentStep}
      footer={<div className="flex justify-end gap-2">{footer}</div>}
    >
      {body}
    </SidePanel>
  );
}
