'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextInput } from '@/shared/components/ui/Field';
import { SidePanel } from '@/shared/components/ui/SidePanel';

import { inviteFormSchema, type PermissionView, type UserView } from '../schemas/users.schemas';
import { inviteUser } from '../services/users.service';

import { CheckList } from './CheckList';

const EMPTY = { nome: '', email: '', telefone: '', permissoes_ids: [] as string[] };

/** "Convidar": a pessoa recebe por e-mail uma senha provisória e entra com os papéis marcados. */
export function InviteFlow({
  open,
  roles,
  onClose,
  onInvited,
}: {
  open: boolean;
  roles: PermissionView[];
  onClose: () => void;
  onInvited: (user: UserView) => void;
}) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const close = () => {
    setForm(EMPTY);
    setErrors({});
    setState({ busy: false, error: null });
    onClose();
  };

  const submit = async () => {
    const parsed = inviteFormSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message])
        )
      );
      return;
    }
    setErrors({});
    setState({ busy: true, error: null });
    try {
      const user = await inviteUser(form);
      setForm(EMPTY);
      setState({ busy: false, error: null });
      onInvited(user);
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'Não foi possível convidar.',
      });
    }
  };

  return (
    <SidePanel
      title="Convidar"
      open={open}
      onClose={close}
      footer={
        <div className="flex flex-col items-end gap-2">
          {state.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {state.error}
            </p>
          ) : null}
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Convidando…' : 'Convidar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="text-body-md text-ink-secondary">
          A pessoa recebe por e-mail uma senha provisória e troca no primeiro acesso.
        </p>
        <Field label="Nome" error={errors.nome}>
          <TextInput
            value={form.nome}
            aria-invalid={!!errors.nome}
            onChange={(event) => setForm({ ...form, nome: event.target.value })}
          />
        </Field>
        <Field label="E-mail" error={errors.email}>
          <TextInput
            type="email"
            value={form.email}
            aria-invalid={!!errors.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
          />
        </Field>
        <Field label="Telefone" hint="Só dígitos, com DDD (opcional)" error={errors.telefone}>
          <TextInput
            inputMode="numeric"
            value={form.telefone}
            aria-invalid={!!errors.telefone}
            onChange={(event) => setForm({ ...form, telefone: event.target.value })}
          />
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-body-md font-medium text-ink-secondary">Papéis</span>
          <CheckList
            legend="Papéis"
            options={roles.map((role) => ({
              id: role.id,
              label: role.nome,
              hint: role.descricao ?? undefined,
            }))}
            checked={new Set(form.permissoes_ids)}
            onToggle={(id, on) =>
              setForm({
                ...form,
                permissoes_ids: on
                  ? [...form.permissoes_ids, id]
                  : form.permissoes_ids.filter((current) => current !== id),
              })
            }
          />
          {errors.permissoes_ids ? (
            <span role="alert" className="text-caption text-destructive">
              {errors.permissoes_ids}
            </span>
          ) : null}
        </div>
      </div>
    </SidePanel>
  );
}
