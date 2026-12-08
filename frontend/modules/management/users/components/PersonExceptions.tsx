'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { exceptionFormSchema, type PersonAccess } from '../schemas/access.schemas';
import { closeException, getPersonAccess, openException } from '../services/access.service';
import { capitalize } from '../utils/accessMatrix';

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

/**
 * As exceções de permissão de uma pessoa: concede ou retira uma capacidade só dela, por cima dos
 * papéis, com o motivo. Vale na hora e fica na Auditoria; encerrar a exceção devolve a pessoa aos
 * papéis.
 */
export function PersonExceptions({ userId }: { userId: string }) {
  const remote = useRemote(userId, getPersonAccess);
  const [latest, setLatest] = useState<PersonAccess | null>(null);
  const [form, setForm] = useState({ capacidade: '', concedida: 'true', motivo: '' });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const access = latest ?? (remote?.status === 'ready' ? remote.data : null);

  const run = async (work: () => Promise<PersonAccess>, then?: () => void) => {
    setState({ busy: true, error: null });
    try {
      setLatest(await work());
      setState({ busy: false, error: null });
      then?.();
    } catch (failure) {
      setState({
        busy: false,
        error: failure instanceof Error ? failure.message : 'A alteração falhou.',
      });
    }
  };

  if (remote?.status === 'error' && !access) {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!access) return <LoadingSkeleton variant="table" rows={2} />;

  const granting = form.concedida === 'true';
  const exceptions = access.capacidades.filter((capability) => capability.excecao !== null);
  // Só faz sentido conceder o que os papéis não dão, e retirar o que dão.
  const options = access.capacidades.filter(
    (capability) => capability.excecao === null && capability.pelo_papel !== granting
  );
  const chosen = options.some((option) => option.id === form.capacidade) ? form.capacidade : '';
  const parsed = exceptionFormSchema.safeParse({
    capacidade: chosen,
    concedida: granting,
    motivo: form.motivo,
  });

  return (
    <div className="flex flex-col gap-4">
      {exceptions.length === 0 ? null : (
        <ul className="flex flex-col gap-3">
          {exceptions.map((capability) => (
            <li key={capability.id} className="flex flex-col gap-1 rounded-sm bg-canvas-soft p-3">
              <span className="flex flex-wrap items-center gap-2 text-body-md text-ink">
                {capitalize(capability.nome)}
                <Pill tone="gold">{capability.excecao?.concedida ? 'Concedida' : 'Retirada'}</Pill>
              </span>
              <span className="text-caption text-ink-secondary">{capability.excecao?.motivo}</span>
              <span className="tnum text-caption text-ink-mute">
                {capability.excecao?.por ? `${capability.excecao.por}, ` : ''}
                {capability.excecao ? dateTime(capability.excecao.em) : ''}
              </span>
              <div>
                <Button
                  variant="ghost"
                  disabled={state.busy}
                  onClick={() => void run(() => closeException(userId, capability.id))}
                >
                  Encerrar exceção
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!parsed.success) return;
          void run(
            () => openException(userId, parsed.data),
            () => setForm({ capacidade: '', concedida: form.concedida, motivo: '' })
          );
        }}
      >
        <Field label="Ação">
          <Select
            value={form.concedida}
            onChange={(event) =>
              setForm({ ...form, concedida: event.target.value, capacidade: '' })
            }
          >
            <option value="true">Conceder Permissão Adicional</option>
            <option value="false">Remover Permissão Padrão</option>
          </Select>
        </Field>
        <Field label="Capacidade">
          <Select
            value={chosen}
            onChange={(event) => setForm({ ...form, capacidade: event.target.value })}
          >
            <option value="">Escolha…</option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {capitalize(option.nome)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Motivo">
          <TextInput
            value={form.motivo}
            maxLength={300}
            onChange={(event) => setForm({ ...form, motivo: event.target.value })}
          />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
        <div>
          <Button variant="secondary" type="submit" disabled={state.busy || !parsed.success}>
            {state.busy ? 'Salvando…' : 'Registrar exceção'}
          </Button>
        </div>
      </form>
    </div>
  );
}
