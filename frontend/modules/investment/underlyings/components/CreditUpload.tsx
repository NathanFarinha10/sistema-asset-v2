'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { SidePanel } from '@/shared/components/ui/SidePanel';

import type { UploadAnalysis, UploadOutcome } from '../schemas/upload.schemas';
import {
  downloadUploadTemplate,
  previewUpload,
  sendUpload,
  type PaymentLayout,
  type UploadKind,
  type UploadOptions,
} from '../services/upload.service';
import { blockerOf, fileSize, hasChanges } from '../utils/uploadView';

import { UploadReview } from './UploadReview';

const STEPS = ['Escolher arquivo', 'Conferir', 'Pronto'];
const AUTO = '';

const KINDS: { id: UploadKind; label: string; hint: string }[] = [
  {
    id: 'pagamentos',
    label: 'Pagamentos da carteira',
    hint: 'Alimenta os recebimentos por mês e o rastro de inadimplência.',
  },
  {
    id: 'servicer',
    label: 'Arquivo mensal da servicer',
    hint: 'Atualiza as CCIs: saldo, atraso, garantia e execução, por data-base.',
  },
];

type FlowState =
  | { step: 'choose'; error?: string }
  | { step: 'reading' }
  | { step: 'review'; analysis: UploadAnalysis; busy: boolean; error?: string }
  | { step: 'saving'; analysis: UploadAnalysis }
  | { step: 'done'; outcome: UploadOutcome };

const message = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function saveBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

interface CreditUploadProps {
  onClose: () => void;
  /** Gravou: quem abriu recarrega os números. */
  onSent: () => void;
}

/**
 * Enviar o arquivo que alimenta o painel de CCIs: o mensal da servicer ou o de pagamentos. Prévia sem
 * gravar, mapeamento confirmado por quem envia (e lembrado no próximo envio) e só então a gravação.
 */
export function CreditUpload({ onClose, onSent }: CreditUploadProps) {
  const [kind, setKind] = useState<UploadKind>('pagamentos');
  const [layout, setLayout] = useState<PaymentLayout | typeof AUTO>(AUTO);
  const [file, setFile] = useState<File | null>(null);
  const [dataBase, setDataBase] = useState('');
  const [defaultVehicle, setDefaultVehicle] = useState('');
  const [state, setState] = useState<FlowState>({ step: 'choose' });

  const optionsFor = (
    analysis?: UploadAnalysis,
    mapping?: Record<string, string>
  ): UploadOptions => ({
    formato: kind === 'pagamentos' ? (analysis?.formato ?? (layout || null)) : null,
    mapeamento: mapping ?? null,
    dataBase: dataBase || null,
    veiculoPadrao: kind === 'servicer' ? defaultVehicle.trim() || null : null,
  });

  const read = async () => {
    if (!file) return;
    setState({ step: 'reading' });
    try {
      const analysis = await previewUpload(kind, file, optionsFor());
      setState({ step: 'review', analysis, busy: false });
    } catch (error) {
      setState({ step: 'choose', error: message(error, 'Não foi possível ler o arquivo.') });
    }
  };

  const remap = async (analysis: UploadAnalysis, field: string, column: string) => {
    if (!file) return;
    const mapping = { ...analysis.mapeamento };
    if (column) mapping[field] = column;
    else delete mapping[field];
    setState({ step: 'review', analysis, busy: true });
    try {
      const next = await previewUpload(kind, file, optionsFor(analysis, mapping));
      setState({ step: 'review', analysis: next, busy: false });
    } catch (error) {
      setState({
        step: 'review',
        analysis,
        busy: false,
        error: message(error, 'Não foi possível reler com este mapeamento.'),
      });
    }
  };

  const save = async (analysis: UploadAnalysis) => {
    if (!file) return;
    setState({ step: 'saving', analysis });
    try {
      const outcome = await sendUpload(kind, file, optionsFor(analysis, analysis.mapeamento));
      setState({ step: 'done', outcome });
      onSent();
    } catch (error) {
      setState({
        step: 'review',
        analysis,
        busy: false,
        error: message(error, 'Não foi possível gravar o arquivo.'),
      });
    }
  };

  const template = async () => {
    try {
      const blob = await downloadUploadTemplate(kind, layout || 'parcelas');
      saveBlob(
        `modelo-${kind}${kind === 'pagamentos' ? `-${layout || 'parcelas'}` : ''}.csv`,
        blob
      );
    } catch (error) {
      setState({ step: 'choose', error: message(error, 'Não foi possível baixar o modelo.') });
    }
  };

  let body;
  let footer;
  let currentStep = 0;

  if (state.step === 'choose' || state.step === 'reading') {
    const reading = state.step === 'reading';
    body = (
      <div className="flex flex-col gap-4">
        <Field label="O que você vai enviar" hint={KINDS.find((k) => k.id === kind)?.hint}>
          <Select
            value={kind}
            disabled={reading}
            onChange={(event) => setKind(event.target.value as UploadKind)}
          >
            {KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </Select>
        </Field>
        {kind === 'pagamentos' ? (
          <Field
            label="Formato"
            hint="Por parcela: uma linha por vencimento da CCI. Mensal: o total por veículo e mês."
          >
            <Select
              value={layout}
              disabled={reading}
              onChange={(event) => setLayout(event.target.value as PaymentLayout | typeof AUTO)}
            >
              <option value={AUTO}>Reconhecer pelas colunas</option>
              <option value="parcelas">Por parcela</option>
              <option value="mensal">Mensal por veículo</option>
            </Select>
          </Field>
        ) : null}
        <Field label="Arquivo CSV" hint="CSV ou TXT, até 10 MB. As colunas são lidas pelo nome.">
          <input
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="block w-full text-body-md text-ink file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-primary file:bg-canvas file:px-3 file:py-1 file:text-button-sm file:text-primary"
            disabled={reading}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </Field>
        {file ? (
          <p className="tnum text-caption text-ink-secondary">
            {file.name} · {fileSize(file.size)}
          </p>
        ) : null}
        <Field
          label="Data-base (se o arquivo não trouxer)"
          hint="Vale para as linhas sem data-base própria."
        >
          <DateInput
            value={dataBase}
            disabled={reading}
            onChange={(e) => setDataBase(e.target.value)}
          />
        </Field>
        {kind === 'servicer' ? (
          <Field
            label="Veículo padrão (se o arquivo não trouxer)"
            hint="Só se o arquivo não tiver a coluna de veículo."
          >
            <TextInput
              value={defaultVehicle}
              disabled={reading}
              onChange={(event) => setDefaultVehicle(event.target.value)}
            />
          </Field>
        ) : null}
        {state.step === 'choose' && state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    );
    footer = (
      <>
        <Button variant="ghost" disabled={reading} onClick={template}>
          Baixar modelo
        </Button>
        <Button variant="primary" disabled={!file || reading} onClick={read}>
          {reading ? 'Lendo…' : 'Ler arquivo'}
        </Button>
      </>
    );
  } else if (state.step === 'review' || state.step === 'saving') {
    currentStep = 1;
    const { analysis } = state;
    const saving = state.step === 'saving';
    const busy = saving || (state.step === 'review' && state.busy);
    const changes = hasChanges(analysis);
    body = (
      <div className="flex flex-col gap-4">
        <UploadReview
          analysis={analysis}
          busy={busy}
          onMap={(field, column) => void remap(analysis, field, column)}
        />
        {!blockerOf(analysis) && !changes ? (
          <p role="status" className="text-body-md text-ink">
            Nada mudou: o sistema já tem estes dados.
          </p>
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
        <Button variant="ghost" disabled={busy} onClick={() => setState({ step: 'choose' })}>
          Trocar arquivo
        </Button>
        <Button variant="primary" disabled={busy || !changes} onClick={() => void save(analysis)}>
          {saving ? 'Gravando…' : 'Gravar'}
        </Button>
      </>
    );
  } else {
    currentStep = 2;
    const { outcome } = state;
    body = (
      <p role="status" className="text-body-md text-ink">
        {outcome.situacao === 'sem_mudanca'
          ? 'Nada mudou: o sistema já tinha estes dados.'
          : `Arquivo gravado: ${outcome.fatos?.abertos ?? 0} fatos novos e ${outcome.fatos?.fechados ?? 0} substituídos. O arquivo original e o mapeamento ficam guardados no lote.`}
      </p>
    );
    footer = (
      <Button variant="primary" onClick={onClose}>
        Fechar
      </Button>
    );
  }

  return (
    <SidePanel
      title="Enviar arquivo de CCIs"
      open
      onClose={() => {
        if (state.step !== 'saving' && state.step !== 'reading') onClose();
      }}
      steps={STEPS}
      currentStep={currentStep}
      footer={footer}
    >
      {body}
    </SidePanel>
  );
}
