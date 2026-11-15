'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type {
  AssetEventTypeId,
  AssetEventTypeOption,
  AssetOption,
  AssetPreviewBook,
  AssetPreviewResult,
} from '../schemas/assetEvents.schemas';
import { createAssetEvent, previewAssetEvent } from '../services/assetEvents.service';
import {
  assetPreviewKey,
  buildAssetCreateBody,
  buildAssetPreviewBody,
  dataComLabel,
  emptyAssetForm,
  entryTypeLabel,
  type AssetEventForm,
} from '../utils/assetEvents';
import { APPROVALS_ROUTE, classLabel, formatPrecise } from '../utils/events';

export interface NewAssetEventModalProps {
  assets: AssetOption[];
  types: AssetEventTypeOption[];
  onClose: () => void;
  /** O pedido foi enviado: a visão recarrega. */
  onDone: () => void;
}

interface PreviewState {
  busy: boolean;
  error: string | null;
  /** A conferência vale só para o ativo, o tipo, as datas e o valor com que foi feita. */
  forKey: string | null;
  result: AssetPreviewResult | null;
}

interface SubmitState {
  busy: boolean;
  error: string | null;
  done: string | null;
}

const NO_PREVIEW: PreviewState = { busy: false, error: null, forKey: null, result: null };

/** Lançar evento de ativo: confere os livros que receberiam e pede a aprovação. */
export function NewAssetEventModal({ assets, types, onClose, onDone }: NewAssetEventModalProps) {
  const [form, setForm] = useState<AssetEventForm>(emptyAssetForm);
  const [preview, setPreview] = useState<PreviewState>(NO_PREVIEW);
  const [state, setState] = useState<SubmitState>({ busy: false, error: null, done: null });

  const set = <K extends keyof AssetEventForm>(key: K, value: AssetEventForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const locked = state.done !== null;
  const checked = preview.forKey === assetPreviewKey(form) ? preview.result : null;
  const canRequest = checked !== null && checked.livros.length > 0;

  const runPreview = async () => {
    const built = buildAssetPreviewBody(form);
    if (!built.ok) {
      setPreview({ ...NO_PREVIEW, error: built.message });
      return;
    }
    const forKey = assetPreviewKey(form);
    setPreview({ ...NO_PREVIEW, busy: true });
    try {
      const result = await previewAssetEvent(built.body);
      setPreview({ busy: false, error: null, forKey, result });
    } catch (error) {
      setPreview({
        ...NO_PREVIEW,
        error: error instanceof Error ? error.message : 'Não foi possível conferir o evento.',
      });
    }
  };

  const submit = async () => {
    const built = buildAssetCreateBody(form);
    if (!built.ok) {
      setState({ busy: false, error: built.message, done: null });
      return;
    }
    setState({ busy: true, error: null, done: null });
    try {
      const result = await createAssetEvent(built.body);
      const books = `${result.livros} ${result.livros === 1 ? 'livro' : 'livros'}`;
      setState({
        busy: false,
        error: null,
        done: `Pedido aberto para ${books}, no total de ${formatCurrency(result.total)}. Ele aguarda a aprovação de outra pessoa.`,
      });
      onDone();
    } catch (error) {
      setState({
        busy: false,
        done: null,
        error: error instanceof Error ? error.message : 'O pedido de lançamento não foi enviado.',
      });
    }
  };

  return (
    <Modal
      open
      title="Lançar evento de ativo"
      subtitle="Rendimento, juros, amortização ou vencimento de um ativo."
      className="max-w-3xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {locked || !canRequest ? null : (
            <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
              {state.busy ? 'Enviando…' : 'Pedir aprovação'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          Confira antes de pedir: a plataforma mostra quais livros tinham o ativo no fim da data
          com. Outra pessoa aprova em Atividades › Aprovações; quem pede não aprova.
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Ativo">
            <Select
              value={form.instrumentId}
              disabled={locked}
              onChange={(event) => set('instrumentId', event.target.value)}
            >
              <option value="">Escolha o ativo…</option>
              {assets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tipo">
            <Select
              value={form.type}
              disabled={locked}
              onChange={(event) => set('type', event.target.value as AssetEventTypeId | '')}
            >
              <option value="">Escolha o tipo…</option>
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={dataComLabel(form.type)}>
            <DateInput
              value={form.dataCom}
              disabled={locked}
              onChange={(event) => set('dataCom', event.target.value)}
            />
          </Field>
          <Field label="Data de pagamento">
            <DateInput
              value={form.paymentDate}
              disabled={locked}
              onChange={(event) => set('paymentDate', event.target.value)}
            />
          </Field>
          <Field label="Valor por unidade (R$)">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.unitValue}
              disabled={locked}
              onChange={(event) => set('unitValue', event.target.value)}
            />
          </Field>
        </div>

        <div className="flex flex-col gap-3">
          <div>
            <Button
              variant="secondary"
              disabled={preview.busy || locked}
              onClick={() => void runPreview()}
            >
              {preview.busy ? 'Conferindo…' : 'Conferir'}
            </Button>
          </div>
          {preview.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {preview.error}
            </p>
          ) : null}
          {checked ? <PreviewBlock result={checked} type={form.type} /> : null}
        </div>

        <Field label="Nota (opcional)" hint="No máximo 500 caracteres.">
          <TextArea
            value={form.note}
            maxLength={500}
            disabled={locked}
            onChange={(event) => set('note', event.target.value)}
          />
        </Field>
        <Field
          label="Motivo ou fonte"
          hint="De onde vem o evento: comunicado, informe ou ata. Pelo menos 10 caracteres."
        >
          <TextArea
            value={form.reason}
            disabled={locked}
            onChange={(event) => set('reason', event.target.value)}
          />
        </Field>

        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
        {state.done ? (
          <p role="status" className="text-body-md text-success">
            {state.done}{' '}
            <Link
              href={APPROVALS_ROUTE}
              className="text-primary underline-offset-2 hover:underline"
            >
              Abrir Aprovações
            </Link>
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function PreviewBlock({
  result,
  type,
}: {
  result: AssetPreviewResult;
  type: AssetEventTypeId | '';
}) {
  if (result.livros.length === 0) {
    return (
      <p role="status" className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
        Nenhum livro aberto tinha {result.instrumento} no fim da data com. Não há o que lançar, e o
        pedido não pode ser aberto.
      </p>
    );
  }
  const showExDate = type !== 'vencimento' && Boolean(result.data_ex);
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="tnum text-body-md text-ink-secondary">
        {result.livros.length} {result.livros.length === 1 ? 'livro recebe' : 'livros recebem'}{' '}
        {result.instrumento}, no total de {formatCurrency(result.total)}.
        {showExDate ? ` Data ex: ${formatDate(result.data_ex)}.` : ''}
      </p>
      <DataTable<AssetPreviewBook>
        caption="Livros que receberiam os lançamentos"
        rows={result.livros}
        getRowKey={(row) => row.classe_id}
        maxHeight={240}
        columns={[
          {
            key: 'livro',
            header: 'Livro',
            render: (row) => classLabel(row.fundo, row.classe),
            total: 'Total',
          },
          {
            key: 'quantidade',
            header: 'Quantidade',
            numeric: true,
            render: (row) => formatPrecise(row.quantidade),
          },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (row) => formatCurrency(row.valor),
            total: formatCurrency(result.total),
          },
        ]}
      />
      <div className="flex flex-col gap-1">
        <p className="micro-cap text-ink-mute">Lançamentos previstos</p>
        <ul className="flex list-disc flex-col gap-0.5 pl-5 text-body-md text-ink-secondary">
          {result.livros[0]?.lancamentos.map((entry) => (
            <li key={`${entry.tipo}|${entry.data}`} className="tnum">
              {formatDate(entry.data)} · {entryTypeLabel(entry.tipo)} · {entry.descricao}
            </li>
          ))}
        </ul>
        {result.livros.length > 1 ? (
          <p className="text-caption text-ink-mute">
            Os mesmos lançamentos valem para cada livro, com a quantidade e o valor da tabela.
          </p>
        ) : null}
      </div>
    </div>
  );
}
