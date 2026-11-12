'use client';

import { useState, type Dispatch, type SetStateAction } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { PanelSection } from '@/shared/components/ui/FactList';

import {
  causeFormSchema,
  justifyFormSchema,
  ticketFormSchema,
  type ReconciliationBreak,
} from '../schemas/reconciliation.schemas';
import { registerTicket, requestJustification, setCause } from '../services/reconciliation.service';

interface Cause {
  id: string;
  nome: string;
}

interface ActionState {
  busy: boolean;
  error: string | null;
  done: string | null;
}

const IDLE: ActionState = { busy: false, error: null, done: null };

async function perform(
  set: Dispatch<SetStateAction<ActionState>>,
  task: () => Promise<void>,
  success: string,
  fallback: string
): Promise<boolean> {
  set({ busy: true, error: null, done: null });
  try {
    await task();
    set({ busy: false, error: null, done: success });
    return true;
  } catch (error) {
    set({ busy: false, error: error instanceof Error ? error.message : fallback, done: null });
    return false;
  }
}

function Feedback({ state }: { state: ActionState }) {
  return (
    <>
      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.done ? (
        <p role="status" className="text-body-md text-success">
          {state.done}
        </p>
      ) : null}
    </>
  );
}

function CauseOptions({ causes }: { causes: Cause[] }) {
  return (
    <>
      <option value="">Escolha a causa…</option>
      {causes.map((cause) => (
        <option key={cause.id} value={cause.id}>
          {cause.nome}
        </option>
      ))}
    </>
  );
}

interface FormProps {
  quebra: ReconciliationBreak;
  causes: Cause[];
  onDone: () => void;
}

function CauseForm({ quebra, causes, onDone }: FormProps) {
  const [form, setForm] = useState({ causa: quebra.causa ?? '', observacao: '' });
  const [state, setState] = useState<ActionState>(IDLE);

  const submit = async () => {
    const parsed = causeFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ ...IDLE, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    const note = parsed.data.observacao?.trim() ?? '';
    const ok = await perform(
      setState,
      () =>
        setCause(quebra.id, {
          causa: parsed.data.causa,
          ...(note ? { observacao: note } : {}),
        }),
      'Causa registrada.',
      'A causa não foi registrada.'
    );
    if (ok) onDone();
  };

  return (
    <div className="flex flex-col gap-3">
      <Field label="Causa">
        <Select
          value={form.causa}
          onChange={(event) => setForm((f) => ({ ...f, causa: event.target.value }))}
        >
          <CauseOptions causes={causes} />
        </Select>
      </Field>
      <Field label="Observação (opcional)">
        <TextArea
          value={form.observacao}
          onChange={(event) => setForm((f) => ({ ...f, observacao: event.target.value }))}
        />
      </Field>
      <Feedback state={state} />
      <div>
        <Button variant="secondary" disabled={state.busy} onClick={() => void submit()}>
          {state.busy ? 'Salvando…' : 'Apontar causa'}
        </Button>
      </div>
    </div>
  );
}

function TicketForm({ quebra, onDone }: Pick<FormProps, 'quebra' | 'onDone'>) {
  const [form, setForm] = useState({ referencia: '', texto: '' });
  const [state, setState] = useState<ActionState>(IDLE);

  const submit = async () => {
    const parsed = ticketFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ ...IDLE, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    const reference = parsed.data.referencia?.trim() ?? '';
    const ok = await perform(
      setState,
      () =>
        registerTicket(quebra.id, {
          texto: parsed.data.texto,
          ...(reference ? { referencia: reference } : {}),
        }),
      'Chamado registrado.',
      'O chamado não foi registrado.'
    );
    if (ok) {
      setForm({ referencia: '', texto: '' });
      onDone();
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-md text-ink-mute">
        A plataforma só registra que o chamado foi aberto com o administrador: o protocolo ou
        assunto e o que foi perguntado. Ela não envia nada a ele.
      </p>
      <Field label="Protocolo ou assunto (opcional)">
        <TextInput
          className="tnum"
          value={form.referencia}
          onChange={(event) => setForm((f) => ({ ...f, referencia: event.target.value }))}
        />
      </Field>
      <Field label="O que foi perguntado" hint="Pelo menos 5 caracteres.">
        <TextArea
          value={form.texto}
          onChange={(event) => setForm((f) => ({ ...f, texto: event.target.value }))}
        />
      </Field>
      <Feedback state={state} />
      <div>
        <Button variant="secondary" disabled={state.busy} onClick={() => void submit()}>
          {state.busy ? 'Registrando…' : 'Registrar chamado'}
        </Button>
      </div>
    </div>
  );
}

function JustifyForm({ quebra, causes, onDone }: FormProps) {
  const [form, setForm] = useState({ causa: quebra.causa ?? '', motivo: '' });
  const [state, setState] = useState<ActionState>(IDLE);

  const submit = async () => {
    const parsed = justifyFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ ...IDLE, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    const ok = await perform(
      setState,
      async () => {
        await requestJustification(quebra.id, parsed.data);
      },
      'Pedido enviado. Ele aguarda a aprovação de outra pessoa.',
      'O pedido de justificativa não foi enviado.'
    );
    if (ok) onDone();
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-md text-ink-mute">
        Justificar é um pedido: outra pessoa aprova em Atividades › Aprovações, e quem pede não
        aprova. Nenhum lançamento entra no livro. Aprovada, a quebra fecha como justificada e não
        reabre enquanto a diferença for a mesma.
      </p>
      <Field label="Causa">
        <Select
          value={form.causa}
          onChange={(event) => setForm((f) => ({ ...f, causa: event.target.value }))}
        >
          <CauseOptions causes={causes} />
        </Select>
      </Field>
      <Field label="Motivo" hint="Pelo menos 10 caracteres.">
        <TextArea
          value={form.motivo}
          onChange={(event) => setForm((f) => ({ ...f, motivo: event.target.value }))}
        />
      </Field>
      <Feedback state={state} />
      <div>
        <Button variant="secondary" disabled={state.busy} onClick={() => void submit()}>
          {state.busy ? 'Enviando…' : 'Pedir justificativa'}
        </Button>
      </div>
    </div>
  );
}

export interface BreakActionsProps extends FormProps {
  /** A quebra já tem um pedido de justificativa aguardando: o formulário dá lugar ao link. */
  pendingRequest: boolean;
}

/** As três ações sobre uma quebra aberta; nenhuma lança no livro. */
export function BreakActions({ quebra, causes, onDone, pendingRequest }: BreakActionsProps) {
  return (
    <>
      <PanelSection title="Apontar causa">
        <CauseForm quebra={quebra} causes={causes} onDone={onDone} />
      </PanelSection>
      <PanelSection title="Registrar chamado ao administrador">
        <TicketForm quebra={quebra} onDone={onDone} />
      </PanelSection>
      {pendingRequest ? null : (
        <PanelSection title="Pedir justificativa">
          <JustifyForm quebra={quebra} causes={causes} onDone={onDone} />
        </PanelSection>
      )}
    </>
  );
}
