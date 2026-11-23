'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field } from '@/shared/components/ui/Field';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { formatCnpj, formatDate, formatNumber } from '@/shared/utils/format';

import type { Finding, Preview, SendResult, SummaryPosition } from '../schemas/ingestion.schemas';
import { previewFile, sendFile } from '../services/ingestion.service';
import { formatBytes } from '../utils/ingestionQuery';

import { CheckTable, FindingList } from './FindingList';
import { ValidationStatus } from './ValidationStatus';

const STEPS = ['Escolher XML', 'Revisar validação', 'Confirmação'];

type FlowState =
  | { step: 'choose'; file: File | null; error?: string }
  | { step: 'reading'; file: File }
  | { step: 'review'; file: File; preview: Preview; error?: string }
  | { step: 'saving'; preview: Preview }
  | { step: 'done'; result: SendResult };

const initialState: FlowState = { step: 'choose', file: null };

const message = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const needsReview = (position: SummaryPosition) =>
  position.situacao === 'pendente' || !position.concilia;

function ValidationResults({
  positions,
  findings,
}: {
  positions: SummaryPosition[];
  findings: Finding[];
}) {
  return (
    <div className="flex flex-col gap-3">
      <FindingList findings={findings} />
      {positions.map((position) => {
        const review = needsReview(position);
        const warnings =
          position.achados.length > 0 || position.conferencias.some((check) => !check.fecha);
        const details = position.achados.length > 0 || position.conferencias.length > 0;
        return (
          <article key={position.indice} className="rounded-lg border border-hairline p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="tnum text-heading-md text-ink-heading">
                  {position.nome_no_arquivo || formatCnpj(position.fundo_cnpj)}
                </h3>
                <p className="tnum text-caption text-ink-secondary">
                  {formatDate(position.data)} · {formatNumber(position.linhas)} linhas
                  {position.isin_header ? ` · ${position.isin_header}` : ''}
                </p>
              </div>
              <ValidationStatus state={review ? 'attention' : warnings ? 'warning' : 'valid'} />
            </div>
            {details ? (
              <details className="mt-3" open={review || undefined}>
                <summary className="cursor-pointer text-body-md text-primary">
                  Ver verificações
                </summary>
                <div className="mt-3 flex flex-col gap-3">
                  <FindingList findings={position.achados} />
                  {position.conferencias.length > 0 ? (
                    <CheckTable checks={position.conferencias} />
                  ) : null}
                </div>
              </details>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

interface SendFileFlowProps {
  onClose: () => void;
  onOpenFile: (fileId: string) => void;
  onSent: () => void;
}

export function SendFileFlow({ onClose, onOpenFile, onSent }: SendFileFlowProps) {
  const [state, setState] = useState<FlowState>(initialState);

  const validate = async (file: File) => {
    setState({ step: 'reading', file });
    try {
      setState({ step: 'review', file, preview: await previewFile(file) });
    } catch (error) {
      setState({
        step: 'choose',
        file,
        error: message(error, 'Não foi possível validar o XML.'),
      });
    }
  };

  const save = async (file: File, preview: Preview) => {
    setState({ step: 'saving', preview });
    try {
      setState({ step: 'done', result: await sendFile(file) });
      onSent();
    } catch (error) {
      setState({
        step: 'review',
        file,
        preview,
        error: message(error, 'Não foi possível salvar o XML.'),
      });
    }
  };

  let body;
  let footer;
  let currentStep = 0;

  if (state.step === 'choose' || state.step === 'reading') {
    const { file } = state;
    const reading = state.step === 'reading';
    body = (
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink">
          Selecione o XML que você recebeu do administrador. Você verá o resultado da validação
          antes de decidir se quer salvar.
        </p>
        <Field
          label="Arquivo XML"
          hint="XML ANBIMA 4.01, até 25 MB."
          error={state.step === 'choose' ? state.error : undefined}
        >
          <input
            type="file"
            accept=".xml,application/xml,text/xml"
            className="block w-full text-body-md text-ink file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-primary file:bg-canvas file:px-3 file:py-1 file:text-button-sm file:text-primary"
            disabled={reading}
            onChange={(event) =>
              setState({ step: 'choose', file: event.target.files?.[0] ?? null })
            }
          />
        </Field>
        {file ? (
          <p className="tnum text-caption text-ink-secondary">
            {file.name} · {formatBytes(file.size)}
          </p>
        ) : null}
      </div>
    );
    footer = (
      <Button variant="primary" disabled={!file || reading} onClick={() => file && validate(file)}>
        {reading ? 'Validando…' : 'Validar XML'}
      </Button>
    );
  } else if (state.step === 'review' || state.step === 'saving') {
    currentStep = 1;
    const { preview } = state;
    const duplicate = preview.ja_recebido;
    const refused = preview.situacao === 'recusado';
    const hasReview = preview.achados_do_arquivo.length > 0 || preview.carteiras.some(needsReview);
    const reviewMessage = refused
      ? 'O XML foi recusado. Você pode trocar o arquivo ou guardar o original com o motivo da recusa.'
      : hasReview
        ? 'A validação encontrou pontos para revisar. Se continuar, o histórico vai guardar o resultado da validação.'
        : 'As verificações principais passaram. Confira o fundo e a data antes de salvar.';
    body = (
      <div className="flex flex-col gap-4">
        <p className="tnum break-all text-caption text-ink-secondary">{preview.nome}</p>
        <p role="status" className="text-body-md text-ink">
          {duplicate ? `Este XML já está no histórico como “${duplicate.nome}”.` : reviewMessage}
        </p>
        {!duplicate ? (
          <ValidationResults positions={preview.carteiras} findings={preview.achados_do_arquivo} />
        ) : null}
        {state.step === 'review' && state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    );
    footer = (
      <>
        <Button
          variant="ghost"
          disabled={state.step === 'saving'}
          onClick={() => setState(initialState)}
        >
          Trocar arquivo
        </Button>
        {duplicate ? (
          <Button variant="primary" onClick={() => onOpenFile(duplicate.arquivo_id)}>
            Ver no histórico
          </Button>
        ) : (
          <Button
            variant="primary"
            disabled={state.step === 'saving'}
            onClick={() => state.step === 'review' && save(state.file, preview)}
          >
            {state.step === 'saving'
              ? 'Salvando…'
              : refused
                ? 'Registrar recusa'
                : hasReview
                  ? 'Salvar para revisão'
                  : 'Salvar no histórico'}
          </Button>
        )}
      </>
    );
  } else {
    currentStep = 2;
    const { result } = state;
    const savedMessage = result.ja_recebido
      ? 'Este XML já está no histórico.'
      : result.situacao_da_execucao === 'recusada'
        ? 'A recusa foi registrada. Nenhuma carteira foi importada.'
        : 'O XML e o resultado da validação foram salvos no histórico.';
    body = (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-body-md text-ink">
          {savedMessage}
        </p>
        {result.versoes_substituidas > 0 ? (
          <p className="text-body-md text-ink-secondary">
            As versões anteriores da mesma data continuam guardadas.
          </p>
        ) : null}
        <ValidationResults positions={result.carteiras} findings={result.achados_do_arquivo} />
      </div>
    );
    footer = (
      <Button variant="primary" onClick={() => onOpenFile(result.arquivo_id)}>
        Ver no histórico
      </Button>
    );
  }

  return (
    <SidePanel
      title="Nova carteira"
      open
      onClose={() => {
        if (state.step !== 'saving') onClose();
      }}
      steps={STEPS}
      currentStep={currentStep}
      footer={footer}
    >
      {body}
    </SidePanel>
  );
}
