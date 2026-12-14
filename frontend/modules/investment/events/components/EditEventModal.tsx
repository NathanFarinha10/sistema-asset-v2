'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { formatDate } from '@/shared/utils/format';

import type { QuotaEvent } from '../schemas/events.schemas';
import { editEvent } from '../services/events.service';
import { APPROVALS_ROUTE, buildEditBody, editFormFor, type EditForm } from '../utils/events';

export interface EditEventModalProps {
  event: QuotaEvent;
  onClose: () => void;
  /** O pedido foi enviado: a visão recarrega. */
  onDone: () => void;
}

/**
 * Pede a edição de um evento ativo (data, valor ou fator); outra pessoa aprova. Aprovada, a edição
 * anula o evento atual, que fica no histórico, e põe o evento com os dados novos no lugar.
 */
export function EditEventModal({ event, onClose, onDone }: EditEventModalProps) {
  const [form, setForm] = useState<EditForm>(() => editFormFor(event));
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: boolean }>({
    busy: false,
    error: null,
    done: false,
  });
  const set = <K extends keyof EditForm>(key: K, value: EditForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    const built = buildEditBody(event, form);
    if (!built.ok) {
      setState({ busy: false, done: false, error: built.message });
      return;
    }
    setState({ busy: true, error: null, done: false });
    try {
      await editEvent(event.id, built.body);
      setState({ busy: false, error: null, done: true });
      onDone();
    } catch (error) {
      setState({
        busy: false,
        done: false,
        error: error instanceof Error ? error.message : 'O pedido de edição não foi enviado.',
      });
    }
  };

  const split = event.tipo === 'grupamento';

  return (
    <Modal
      open
      title="Editar evento"
      subtitle={`${event.tipo_nome} de ${formatDate(event.data)}.`}
      className="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {state.done ? null : (
            <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
              {state.busy ? 'Enviando…' : 'Enviar pedido'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-mute">
          A edição é um pedido: outra pessoa aprova em Atividades › Aprovações. O evento atual fica
          no histórico, marcado como anulado, e o evento com os dados novos passa a ajustar a cota.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Data do evento">
            <DateInput
              value={form.date}
              disabled={state.done}
              onChange={(change) => set('date', change.target.value)}
            />
          </Field>
          {split ? (
            <Field label="Fator">
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={form.factor}
                disabled={state.done}
                onChange={(change) => set('factor', change.target.value)}
              />
            </Field>
          ) : (
            <>
              <Field label="Valor total (R$)">
                <TextInput
                  className="tnum"
                  inputMode="decimal"
                  value={form.totalValue}
                  disabled={state.done}
                  onChange={(change) => set('totalValue', change.target.value)}
                />
              </Field>
              <Field label="Valor por cota (R$)">
                <TextInput
                  className="tnum"
                  inputMode="decimal"
                  value={form.perQuota}
                  disabled={state.done}
                  onChange={(change) => set('perQuota', change.target.value)}
                />
              </Field>
            </>
          )}
        </div>
        {split ? null : (
          <p className="text-caption text-ink-mute">
            Mude o valor total ou o valor por cota: a plataforma recalcula o outro pela quantidade
            de cotas do dia.
          </p>
        )}
        <Field label="Nota (opcional)">
          <TextArea
            value={form.note}
            disabled={state.done}
            onChange={(change) => set('note', change.target.value)}
          />
        </Field>
        <Field label="Motivo da edição" hint="O que mudou e por quê. Pelo menos 10 caracteres.">
          <TextArea
            value={form.reason}
            disabled={state.done}
            onChange={(change) => set('reason', change.target.value)}
          />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
        {state.done ? (
          <p role="status" className="text-body-md text-success">
            Pedido enviado.{' '}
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
