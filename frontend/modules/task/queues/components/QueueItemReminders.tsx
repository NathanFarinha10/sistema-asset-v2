'use client';

import { Bell } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, FieldAction, Select, TextInput } from '@/shared/components/ui/Field';
import { PanelSection } from '@/shared/components/ui/FactList';
import { formatDate } from '@/shared/utils/format';

import type { TaskReminder } from '../schemas/queue.schemas';
import { addReminder, cancelReminder } from '../services/queue.service';

/** Quantos dias úteis antes do prazo a pessoa pode escolher (a API aceita até 30). */
const DAYS_BEFORE = [0, 1, 2, 3, 5, 10];

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const daysLabel = (days: number) =>
  days === 0 ? 'No dia do prazo' : `${days} ${days === 1 ? 'dia útil' : 'dias úteis'} antes`;

export interface QueueItemRemindersProps {
  itemId: string;
  reminders: TaskReminder[];
  /** Só a tarefa aberta recebe lembrete novo. */
  open: boolean;
  /** A regra relativa ao prazo só existe quando a tarefa tem prazo. */
  hasDueDate: boolean;
  /** Criou ou cancelou um lembrete: a tarefa recarrega. */
  onChanged: () => void;
}

/**
 * Os lembretes da tarefa (16/12/2026): quando avisar quem está com ela, pelo sino do cabeçalho.
 * Dois tipos de regra: N dias úteis antes do prazo ou um dia fixo. Cancelar não apaga: o histórico
 * da tarefa guarda a regra e quem a cancelou. Quem pode é a API que confere.
 */
export function QueueItemReminders({
  itemId,
  reminders,
  open,
  hasDueDate,
  onChanged,
}: QueueItemRemindersProps) {
  const [kind, setKind] = useState<'antes_do_prazo' | 'data_fixa'>(
    hasDueDate ? 'antes_do_prazo' : 'data_fixa'
  );
  const [days, setDays] = useState('1');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const run = async (action: () => Promise<void>, fallback: string) => {
    setState({ busy: true, error: null });
    try {
      await action();
      setState({ busy: false, error: null });
    } catch (error) {
      setState({ busy: false, error: errorText(error, fallback) });
    }
  };

  const create = () =>
    run(async () => {
      const trimmed = note.trim() || null;
      await addReminder(
        itemId,
        kind === 'antes_do_prazo'
          ? { tipo: 'antes_do_prazo', dias_uteis_antes: Number(days), nota: trimmed }
          : { tipo: 'data_fixa', data: date, nota: trimmed }
      );
      setNote('');
      setDate('');
      onChanged();
    }, 'O lembrete não foi criado.');

  const cancel = (reminder: TaskReminder) =>
    run(async () => {
      await cancelReminder(reminder.id);
      onChanged();
    }, 'O lembrete não foi cancelado.');

  return (
    <PanelSection title={reminders.length > 0 ? `Lembretes (${reminders.length})` : 'Lembretes'}>
      {reminders.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhum lembrete nesta tarefa.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {reminders.map((reminder) => (
            <li key={reminder.id} className="flex items-start justify-between gap-2">
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="flex items-center gap-2 text-body-md text-ink">
                  <Bell size={14} aria-hidden className="shrink-0 text-ink-mute" />
                  <span>{reminder.descricao}</span>
                </span>
                <span className="tnum text-caption text-ink-mute">
                  {reminder.avisa_em
                    ? `Avisa em ${formatDate(reminder.avisa_em)}`
                    : 'Avisa quando a tarefa tiver prazo'}
                  {reminder.criado_por ? ` · criado por ${reminder.criado_por}` : ''}
                </span>
                {reminder.nota ? (
                  <span className="text-body-md text-ink-secondary">{reminder.nota}</span>
                ) : null}
              </span>
              {open ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={state.busy}
                  aria-label={`Cancelar o lembrete: ${reminder.descricao}`}
                  onClick={() => void cancel(reminder)}
                >
                  Cancelar
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2">
            <Field label="Avisar" className="min-w-0 flex-1">
              <Select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
                <option value="antes_do_prazo" disabled={!hasDueDate}>
                  Antes do prazo
                </option>
                <option value="data_fixa">Em um dia</option>
              </Select>
            </Field>
            {kind === 'antes_do_prazo' ? (
              <Field label="Quando" className="min-w-0 flex-1">
                <Select value={days} onChange={(event) => setDays(event.target.value)}>
                  {DAYS_BEFORE.map((value) => (
                    <option key={value} value={value}>
                      {daysLabel(value)}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Field label="Dia" className="min-w-0 flex-1">
                <DateInput value={date} onChange={(event) => setDate(event.target.value)} />
              </Field>
            )}
          </div>
          <div className="flex items-start gap-2">
            <Field
              label="Nota (opcional)"
              hint="Aparece no aviso, no lugar da regra."
              className="min-w-0 flex-1"
            >
              <TextInput
                maxLength={300}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
            <FieldAction>
              <Button
                size="sm"
                variant="secondary"
                disabled={state.busy || (kind === 'data_fixa' && !date)}
                onClick={() => void create()}
              >
                Adicionar lembrete
              </Button>
            </FieldAction>
          </div>
          <p className="text-caption text-ink-mute">
            Quem está com a tarefa recebe o aviso no sino, a partir do dia da regra.
          </p>
        </div>
      ) : null}

      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
    </PanelSection>
  );
}
