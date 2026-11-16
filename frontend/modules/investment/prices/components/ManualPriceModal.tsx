'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import type { PriceAsset } from '../schemas/prices.schemas';
import { requestManualPrice } from '../services/prices.service';
import {
  APPROVALS_ROUTE,
  buildManualBody,
  currentPriceText,
  differencePoints,
  emptyManualForm,
  formatPoints,
  isoDate,
  MANUAL_MODAL_INTRO,
  parseDecimal,
  type ManualPriceForm,
} from '../utils/prices';

export interface ManualPriceModalProps {
  /** Os ativos da visão geral: o preço vigente de cada um vem daí. */
  assets: PriceAsset[];
  /** O ativo já escolhido (vem do detalhe); vazio deixa a pessoa escolher. */
  initialInstrumentId: string;
  /** A data inicial do pedido (já limitada a hoje). */
  initialDate: string;
  onClose: () => void;
  /** O pedido foi enviado: a visão recarrega. */
  onDone: () => void;
}

interface SubmitState {
  busy: boolean;
  error: string | null;
  done: boolean;
}

/** Informar preço manual: pede a aprovação; outra pessoa aprova, quem pede não aprova. */
export function ManualPriceModal({
  assets,
  initialInstrumentId,
  initialDate,
  onClose,
  onDone,
}: ManualPriceModalProps) {
  const initial = emptyManualForm(initialInstrumentId, initialDate);
  const [form, setForm] = useState<ManualPriceForm>(initial);
  const [today] = useState(() => isoDate(new Date()));
  const [state, setState] = useState<SubmitState>({ busy: false, error: null, done: false });

  const set = <K extends keyof ManualPriceForm>(key: K, value: ManualPriceForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const asset = assets.find((item) => item.instrumento_id === form.instrumentId) ?? null;
  const difference = differencePoints(parseDecimal(form.price), asset?.preco ?? null);
  const priceHint =
    difference === null
      ? 'Aceita vírgula decimal e ponto de milhar.'
      : `Diferença contra o vigente: ${formatPoints(difference)}. Só informativo.`;
  const currentText = asset ? currentPriceText(asset) : '';

  const submit = async () => {
    const built = buildManualBody(form, today);
    if (!built.ok) {
      setState({ busy: false, error: built.message, done: false });
      return;
    }
    setState({ busy: true, error: null, done: false });
    try {
      await requestManualPrice(built.body);
      setState({ busy: false, error: null, done: true });
      onDone();
    } catch (error) {
      setState({
        busy: false,
        done: false,
        error: error instanceof Error ? error.message : 'O pedido de preço não foi enviado.',
      });
    }
  };

  return (
    <Modal
      open
      title="Informar preço"
      subtitle="Preço manual de um ativo, válido para o ativo em todo fundo."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {state.done ? null : (
            <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
              {state.busy ? 'Enviando…' : 'Pedir aprovação'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">{MANUAL_MODAL_INTRO}</p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Ativo" className="sm:col-span-2">
            <Select
              value={form.instrumentId}
              disabled={state.done}
              onChange={(event) => set('instrumentId', event.target.value)}
            >
              <option value="">Escolha o ativo…</option>
              {assets.map((item) => (
                <option key={item.instrumento_id} value={item.instrumento_id}>
                  {item.nome}
                </option>
              ))}
            </Select>
          </Field>

          {asset ? (
            <p role="status" className="tnum text-body-md text-ink-secondary sm:col-span-2">
              {currentText}
            </p>
          ) : null}

          <Field label="Data do preço" hint="Não pode ser futura.">
            <DateInput
              value={form.date}
              max={today}
              disabled={state.done}
              onChange={(event) => set('date', event.target.value)}
            />
          </Field>
          <Field label="Preço (R$)" hint={priceHint}>
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.price}
              disabled={state.done}
              onChange={(event) => set('price', event.target.value)}
            />
          </Field>
        </div>

        <Field
          label="Motivo e fonte"
          hint="Por que o preço da fonte não serve e de onde vem este. Pelo menos 10 caracteres."
        >
          <TextArea
            value={form.reason}
            disabled={state.done}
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
            Pedido aberto. Ele aguarda a aprovação de outra pessoa.{' '}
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
