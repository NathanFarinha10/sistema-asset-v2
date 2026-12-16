'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { SidePanel } from '@/shared/components/ui/SidePanel';

import {
  USER_STATUSES,
  type PermissionView,
  type UserStatus,
  type UserView,
} from '../schemas/users.schemas';
import { setArea, setRole, updateUser } from '../services/users.service';
import { STATUS_LABELS, WORK_AREAS } from '../types/users.types';

import { CheckList } from './CheckList';
import { PersonExceptions } from './PersonExceptions';

const dateTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'Nunca entrou';

/**
 * A pessoa aberta sobre a lista: dados e situação (salvar), atribuições e áreas (cada marcação
 * grava na hora). Ninguém se apaga: quem sai fica inativo.
 */
export function UserPanel({
  user,
  roles,
  onClose,
  onChanged,
}: {
  user: UserView;
  roles: PermissionView[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [draft, setDraft] = useState({
    nome: user.nome,
    status: user.status as UserStatus,
  });
  const [state, setState] = useState<{ busy: boolean; error: string | null; saved: boolean }>({
    busy: false,
    error: null,
    saved: false,
  });

  const act = async (work: () => Promise<unknown>) => {
    setState({ busy: true, error: null, saved: false });
    try {
      await work();
      setState({ busy: false, error: null, saved: true });
      onChanged();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A alteração falhou.',
        saved: false,
      });
    }
  };

  const dirty = draft.nome.trim() !== user.nome || draft.status !== user.status;
  const roleIds = new Set(roles.filter((r) => user.permissoes.includes(r.nome)).map((r) => r.id));

  return (
    <SidePanel
      title={user.nome}
      open
      onClose={onClose}
      footer={
        <div className="flex flex-col items-end gap-2">
          {state.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {state.error}
            </p>
          ) : state.saved ? (
            <p className="text-body-md text-success">Salvo.</p>
          ) : null}
          <Button
            variant="secondary"
            disabled={state.busy || !dirty || !draft.nome.trim()}
            onClick={() =>
              void act(() =>
                updateUser(user.id, {
                  nome: draft.nome.trim(),
                  status: draft.status,
                })
              )
            }
          >
            {state.busy ? 'Salvando…' : 'Salvar dados'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-8">
        <PanelSection title="Dados">
          <div className="flex flex-col gap-4">
            <Field label="Nome">
              <TextInput
                value={draft.nome}
                onChange={(event) => setDraft({ ...draft, nome: event.target.value })}
              />
            </Field>
            <Field label="Situação">
              <Select
                value={draft.status}
                onChange={(event) =>
                  setDraft({ ...draft, status: event.target.value as UserStatus })
                }
              >
                {USER_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </Field>
            <FactList
              items={[
                ['E-mail', user.email],
                [
                  'Último acesso',
                  <span key="l" className="tnum">
                    {dateTime(user.ultimo_login)}
                  </span>,
                ],
                [
                  'Desde',
                  <span key="c" className="tnum">
                    {dateTime(user.criado_em)}
                  </span>,
                ],
              ]}
            />
          </div>
        </PanelSection>
        <PanelSection title="Atribuições">
          <CheckList
            legend={`Atribuições de ${user.nome}`}
            options={roles.map((role) => ({
              id: role.id,
              label: role.nome,
              hint: role.descricao ?? undefined,
            }))}
            checked={roleIds}
            disabled={state.busy}
            onToggle={(id, on) => void act(() => setRole(user.id, id, on))}
          />
        </PanelSection>
        <PanelSection title="Áreas (filas de Atividades)">
          <CheckList
            legend={`Áreas de ${user.nome}`}
            options={WORK_AREAS.map((area) => ({ id: area.slug, label: area.label }))}
            checked={new Set(user.areas)}
            disabled={state.busy}
            onToggle={(slug, on) => void act(() => setArea(user.id, slug, on))}
          />
        </PanelSection>
        <PanelSection title="Gestoras">
          <div className="flex flex-col gap-3">
            <p className="text-body-md text-ink-secondary">
              {user.gestoras.length > 0
                ? `Membro de ${user.gestoras.map((g) => g.nome).join(', ')}.`
                : 'Não é membro de nenhuma gestora.'}{' '}
              A pessoa vê as tarefas e age só nos fundos dessas gestoras. A participação se edita em{' '}
              <Link className="text-primary underline" href="/gestao/organizacao">
                Organização
              </Link>
              .
            </p>
            <CheckList
              legend={`Acesso de ${user.nome} às gestoras`}
              options={[
                {
                  id: 'todas',
                  label: 'Vê todas as gestoras',
                  hint: 'Sem isso, só as gestoras de que é membro. Administrador e Desenvolvimento já veem todas.',
                },
              ]}
              checked={new Set(user.todas_as_gestoras ? ['todas'] : [])}
              disabled={state.busy}
              onToggle={(_id, on) => void act(() => updateUser(user.id, { todas_as_gestoras: on }))}
            />
          </div>
        </PanelSection>
        <PanelSection title="Exceções de permissão">
          <PersonExceptions userId={user.id} />
        </PanelSection>
      </div>
    </SidePanel>
  );
}
