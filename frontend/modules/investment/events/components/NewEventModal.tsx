'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Modal } from '@/shared/components/ui/Modal';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type {
  EventsClass,
  EventTypeId,
  EventTypeOption,
  PreviewLine,
  PreviewResult,
} from '../schemas/events.schemas';
import { createEvents, previewList } from '../services/events.service';
import {
  APPROVALS_ROUTE,
  buildCreateBody,
  classLabel,
  formatPrecise,
  initialForm,
  previewSummary,
  type EntryMode,
  type EventForm,
  type NewEventInitial,
} from '../utils/events';

export interface NewEventModalProps {
  classes: EventsClass[];
  types: EventTypeOption[];
  initial: NewEventInitial;
  onClose: () => void;
  /** O pedido foi enviado: a visão recarrega. */
  onDone: () => void;
}

interface SubmitState {
  busy: boolean;
  error: string | null;
  done: string | null;
}

interface PreviewState {
  busy: boolean;
  error: string | null;
  /** A conferência vale só para a classe, o tipo e o texto com que foi feita. */
  forKey: string | null;
  result: PreviewResult | null;
}

const NO_PREVIEW: PreviewState = { busy: false, error: null, forKey: null, result: null };

const previewKeyOf = (form: EventForm) => `${form.classId}|${form.type}|${form.listText}`;

/** Lançar evento de cota: um evento, uma lista colada ou um grupamento. Sempre um pedido. */
export function NewEventModal({ classes, types, initial, onClose, onDone }: NewEventModalProps) {
  const [form, setForm] = useState<EventForm>(() => initialForm(initial));
  const [preview, setPreview] = useState<PreviewState>(NO_PREVIEW);
  const [state, setState] = useState<SubmitState>({ busy: false, error: null, done: null });

  const set = <K extends keyof EventForm>(key: K, value: EventForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const isSplit = form.type === 'grupamento';
  const listMode = !isSplit && form.mode === 'list';
  const checked: PreviewResult | null =
    preview.forKey === previewKeyOf(form) ? preview.result : null;

  const runPreview = async () => {
    if (!form.classId || form.type === '' || form.type === 'grupamento') {
      setPreview({ ...NO_PREVIEW, error: 'Escolha a classe e o tipo antes de conferir a lista.' });
      return;
    }
    if (form.listText.trim() === '') {
      setPreview({ ...NO_PREVIEW, error: 'Cole a lista: uma linha por evento.' });
      return;
    }
    const forKey = previewKeyOf(form);
    setPreview({ ...NO_PREVIEW, busy: true });
    try {
      const result = await previewList({
        classId: form.classId,
        type: form.type,
        text: form.listText,
      });
      setPreview({ busy: false, error: null, forKey, result });
    } catch (error) {
      setPreview({
        ...NO_PREVIEW,
        error: error instanceof Error ? error.message : 'Não foi possível conferir a lista.',
      });
    }
  };

  const submit = async () => {
    const built = buildCreateBody(form, checked ? checked.linhas : null);
    if (!built.ok) {
      setState({ busy: false, error: built.message, done: null });
      return;
    }
    setState({ busy: true, error: null, done: null });
    try {
      const result = await createEvents(built.body);
      const count = `${result.eventos} ${result.eventos === 1 ? 'evento' : 'eventos'}`;
      const left =
        built.skipped > 0
          ? ` ${built.skipped} ${built.skipped === 1 ? 'linha ficou' : 'linhas ficaram'} de fora.`
          : '';
      setState({
        busy: false,
        error: null,
        done: `Pedido enviado com ${count}.${left} Ele aguarda a aprovação de outra pessoa.`,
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

  const locked = state.done !== null;

  return (
    <Modal
      open
      title="Lançar evento"
      subtitle="Evento de cota: amortização, rendimento distribuído ou grupamento."
      className="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {locked ? null : (
            <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
              {state.busy ? 'Enviando…' : 'Enviar pedido'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          Outra pessoa aprova em Atividades › Aprovações. Quem pede não aprova. Aprovado, o evento
          ajusta a cota; na classe com livro aberto, o de depois do corte também lança no livro de
          transações (com o valor total pago).
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Classe">
            <Select
              value={form.classId}
              disabled={locked}
              onChange={(event) => set('classId', event.target.value)}
            >
              <option value="">Escolha a classe…</option>
              {classes.map((row) => (
                <option key={row.classe_id} value={row.classe_id}>
                  {classLabel(row.fundo, row.classe)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tipo">
            <Select
              value={form.type}
              disabled={locked}
              onChange={(event) => set('type', event.target.value as EventTypeId | '')}
            >
              <option value="">Escolha o tipo…</option>
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {!isSplit && form.type !== '' ? (
          <FilterChips<EntryMode>
            label="Como lançar"
            value={form.mode}
            onChange={(mode) => set('mode', mode)}
            options={[
              { id: 'single', label: 'Um evento' },
              { id: 'list', label: 'Lista colada' },
            ]}
          />
        ) : null}

        {isSplit ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Data do evento">
              <DateInput
                value={form.date}
                disabled={locked}
                onChange={(event) => set('date', event.target.value)}
              />
            </Field>
            <Field
              label="Fator"
              hint="Quantas cotas viram uma: 20 = 20:1 (grupamento); 0,25 = desdobramento 1:4."
            >
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={form.factor}
                disabled={locked}
                onChange={(event) => set('factor', event.target.value)}
              />
            </Field>
          </div>
        ) : null}

        {!isSplit && form.type !== '' && !listMode ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Data do evento">
              <DateInput
                value={form.date}
                disabled={locked}
                onChange={(event) => set('date', event.target.value)}
              />
            </Field>
            <Field label="Valor total (R$)">
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={form.totalValue}
                disabled={locked}
                onChange={(event) => set('totalValue', event.target.value)}
              />
            </Field>
            <Field label="Valor por cota (R$)">
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={form.perQuota}
                disabled={locked}
                onChange={(event) => set('perQuota', event.target.value)}
              />
            </Field>
            <p className="text-caption text-ink-mute sm:col-span-3">
              Informe o valor total ou o valor por cota: a plataforma completa o outro pela
              quantidade de cotas do dia.
            </p>
          </div>
        ) : null}

        {listMode ? (
          <div className="flex flex-col gap-3">
            <Field
              label="Lista colada"
              hint="Uma linha por evento: data e valor por cota, separados por ponto e vírgula, tabulação ou espaço. Data em dd/mm/aaaa ou aaaa-mm-dd."
            >
              <TextArea
                className="tnum min-h-32"
                value={form.listText}
                disabled={locked}
                onChange={(event) => set('listText', event.target.value)}
              />
            </Field>
            <div>
              <Button
                variant="secondary"
                disabled={preview.busy || locked}
                onClick={() => void runPreview()}
              >
                {preview.busy ? 'Conferindo…' : 'Conferir lista'}
              </Button>
            </div>
            {preview.error ? (
              <p role="alert" className="text-body-md text-destructive">
                {preview.error}
              </p>
            ) : null}
            {checked ? <PreviewBlock result={checked} /> : null}
          </div>
        ) : null}

        <Field label="Nota (opcional)">
          <TextArea
            value={form.note}
            disabled={locked}
            onChange={(event) => set('note', event.target.value)}
          />
        </Field>
        <Field
          label="Origem do evento"
          hint="De onde vem: comunicado, informe ou ata. Pelo menos 10 caracteres."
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

function PreviewBlock({ result }: { result: PreviewResult }) {
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="tnum text-body-md text-ink-secondary">
        {previewSummary(result.linhas, result.erros.length)}
      </p>
      {result.linhas.length > 0 ? (
        <DataTable<PreviewLine>
          caption="Linhas lidas da lista colada"
          rows={result.linhas}
          getRowKey={(row) => `${row.data}|${row.valor_por_cota}`}
          maxHeight={240}
          columns={[
            { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
            {
              key: 'cota',
              header: 'Valor por cota',
              numeric: true,
              render: (row) => formatPrecise(row.valor_por_cota),
            },
            {
              key: 'total',
              header: 'Total calculado',
              numeric: true,
              render: (row) => formatCurrency(row.valor_total),
            },
            {
              key: 'cotas',
              header: 'Cotas',
              numeric: true,
              render: (row) => formatPrecise(row.cotas),
            },
            {
              key: 'problema',
              header: 'Problema',
              render: (row) =>
                row.problema ? <span className="text-overdue">{row.problema}</span> : null,
            },
          ]}
        />
      ) : null}
      {result.erros.length > 0 ? (
        <div role="alert" className="flex flex-col gap-1 text-body-md text-destructive">
          <p>Linhas que não foram lidas:</p>
          <ul className="flex list-disc flex-col gap-0.5 pl-5">
            {result.erros.map((error) => (
              <li key={`${error.linha}|${error.texto}`} className="tnum">
                Linha {error.linha}: “{error.texto}” — {error.motivo}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
