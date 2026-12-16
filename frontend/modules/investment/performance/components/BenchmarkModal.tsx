'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { todayIso } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';

import { BENCHMARK_TYPES, type BenchmarkType } from '../schemas/performance.schemas';
import { createBenchmark, getBenchmarks } from '../services/performance.service';
import {
  TYPE_LABELS,
  benchmarkName,
  buildBenchmarkBody,
  classLabel,
  indicesForType,
  initialBenchmarkForm,
  parseDecimal,
  type BenchmarkForm,
} from '../utils/performance';

const loadCatalog = () => getBenchmarks();

export interface BenchmarkModalProps {
  /** A subclasse já escolhida (vazia na visão Benchmarks). */
  classId: string;
  onClose: () => void;
  /** O benchmark foi cadastrado: a visão recarrega. */
  onDone: () => void;
}

interface SubmitState {
  busy: boolean;
  error: string | null;
  done: boolean;
}

/** Cadastra o benchmark de uma subclasse, com a origem. O anterior é encerrado na véspera. */
export function BenchmarkModal({ classId, onClose, onDone }: BenchmarkModalProps) {
  const remote = useRemote('catalog', loadCatalog);
  const catalog = remote?.status === 'ready' ? remote.data : null;
  const [form, setForm] = useState<BenchmarkForm>(() => initialBenchmarkForm(classId));
  const [state, setState] = useState<SubmitState>({ busy: false, error: null, done: false });

  const set = <K extends keyof BenchmarkForm>(key: K, value: BenchmarkForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const changeType = (type: BenchmarkType | '') =>
    setForm((current) => {
      const allowed = catalog ? indicesForType(catalog.indices, type) : [];
      const keep = allowed.some((item) => item.codigo === current.index);
      return { ...current, type, index: keep ? current.index : '' };
    });

  const submit = async () => {
    if (!catalog) return;
    const built = buildBenchmarkBody(form, catalog.indices, todayIso());
    if (!built.ok) {
      setState({ busy: false, error: built.message, done: false });
      return;
    }
    setState({ busy: true, error: null, done: false });
    try {
      await createBenchmark(built.body);
      setState({ busy: false, error: null, done: true });
      onDone();
    } catch (error) {
      setState({
        busy: false,
        done: false,
        error: error instanceof Error ? error.message : 'O benchmark não foi cadastrado.',
      });
    }
  };

  const preview = benchmarkName({
    type: form.type,
    index: form.index,
    percentage: parseDecimal(form.percentage),
    spread: parseDecimal(form.spread),
  });

  return (
    <Modal
      open
      title="Cadastrar benchmark"
      subtitle="O novo benchmark encerra o anterior da subclasse na véspera."
      className="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {state.done ? null : (
            <Button
              variant="primary"
              disabled={state.busy || catalog === null}
              onClick={() => void submit()}
            >
              {state.busy ? 'Cadastrando…' : 'Cadastrar benchmark'}
            </Button>
          )}
        </>
      }
    >
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {!catalog && remote?.status !== 'error' ? <LoadingSkeleton variant="table" rows={4} /> : null}
      {catalog ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Subclasse">
              <Select
                value={form.classId}
                disabled={state.done}
                onChange={(event) => set('classId', event.target.value)}
              >
                <option value="">Escolha a subclasse…</option>
                {catalog.classes.map((row) => (
                  <option key={row.classe_id} value={row.classe_id}>
                    {classLabel(row.fundo, row.classe)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tipo">
              <Select
                value={form.type}
                disabled={state.done}
                onChange={(event) => changeType(event.target.value as BenchmarkType | '')}
              >
                <option value="">Escolha o tipo…</option>
                {BENCHMARK_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {TYPE_LABELS[type]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Índice"
              hint={form.type === 'percentual' ? 'Só índices de taxa diária.' : undefined}
            >
              <Select
                value={form.index}
                disabled={state.done || form.type === ''}
                onChange={(event) => set('index', event.target.value)}
              >
                <option value="">Escolha o índice…</option>
                {indicesForType(catalog.indices, form.type).map((item) => (
                  <option key={item.codigo} value={item.codigo}>
                    {item.nome}
                  </option>
                ))}
              </Select>
            </Field>
            {form.type === 'percentual' ? (
              <Field label="Percentual do índice (%)" hint="110 = 110% do índice.">
                <TextInput
                  className="tnum"
                  inputMode="decimal"
                  value={form.percentage}
                  disabled={state.done}
                  onChange={(event) => set('percentage', event.target.value)}
                />
              </Field>
            ) : null}
            {form.type === 'spread' ? (
              <Field label="Spread (% a.a.)" hint="6 = índice + 6% ao ano.">
                <TextInput
                  className="tnum"
                  inputMode="decimal"
                  value={form.spread}
                  disabled={state.done}
                  onChange={(event) => set('spread', event.target.value)}
                />
              </Field>
            ) : null}
            <Field label="Vigente desde">
              <DateInput
                value={form.since}
                disabled={state.done}
                onChange={(event) => set('since', event.target.value)}
              />
            </Field>
          </div>

          <Field label="Origem" hint="Regulamento, lâmina ou ata. Pelo menos 5 caracteres.">
            <TextArea
              value={form.source}
              disabled={state.done}
              onChange={(event) => set('source', event.target.value)}
            />
          </Field>

          <p className="tnum text-body-md text-ink-secondary">
            Nome do benchmark: <span className="font-medium text-ink">{preview ?? '—'}</span>
          </p>

          {state.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {state.error}
            </p>
          ) : null}
          {state.done ? (
            <p role="status" className="text-body-md text-success">
              Benchmark cadastrado.
            </p>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
