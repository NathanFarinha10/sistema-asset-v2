'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { EmptyState } from '@/shared/components/ui/States';
import { formatCnpj, formatDate, formatNumber } from '@/shared/utils/format';

import type { IssuerGroup } from '../schemas/issuer.schemas';
import { createGroup, endGroup, updateGroup } from '../services/issuer.service';

type Busy = { busy: boolean; error: string | null };
const IDLE: Busy = { busy: false, error: null };
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'A ação falhou.');

function GroupModal({
  group,
  onClose,
  onSaved,
}: {
  group?: IssuerGroup;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(group?.nome ?? '');
  const [notes, setNotes] = useState(group?.observacoes ?? '');
  const [state, setState] = useState<Busy>(IDLE);
  const submit = async () => {
    if (name.trim().length < 2) {
      setState({ busy: false, error: 'Dê um nome ao grupo.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      if (group) {
        await updateGroup(group.id, {
          ...(name.trim() !== group.nome ? { nome: name.trim() } : {}),
          ...(notes.trim() !== (group.observacoes ?? '')
            ? { observacoes: notes.trim() || null }
            : {}),
        });
      } else {
        await createGroup(name.trim(), notes.trim() || null);
      }
      onSaved();
    } catch (error) {
      setState({ busy: false, error: messageOf(error) });
    }
  };
  return (
    <Modal
      title={group ? 'Editar grupo econômico' : 'Novo grupo econômico'}
      subtitle="A exposição do grupo soma a de todos os emissores que estão nele."
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : group ? 'Salvar' : 'Criar grupo'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Nome do grupo">
          <TextInput value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Observações">
          <TextArea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export interface GroupsViewProps {
  groups: IssuerGroup[];
  canEdit: boolean;
  /** Abre o emissor no painel. */
  onOpenIssuer: (id: string) => void;
  onChanged: () => void;
}

/**
 * Os grupos econômicos, com os emissores de cada um. Entra-se num grupo pela edição do emissor
 * ("Mover para grupo"); o grupo vazio pode ser encerrado.
 */
export function GroupsView({ groups, canEdit, onOpenIssuer, onChanged }: GroupsViewProps) {
  const [dialog, setDialog] = useState<{ group?: IssuerGroup } | null>(null);
  const [state, setState] = useState<Busy>(IDLE);
  const end = async (id: string) => {
    setState({ busy: true, error: null });
    try {
      await endGroup(id);
      setState(IDLE);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: messageOf(error) });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => setDialog({})}>
            Novo grupo
          </Button>
        </div>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
      {groups.length === 0 ? (
        <EmptyState title="Nenhum grupo econômico">
          O sistema anterior não tinha esse dado. Crie o grupo e depois mova os emissores para ele,
          pela edição de cada emissor.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {groups.map((group) => (
            <li
              key={group.id}
              className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col">
                  <span className="text-heading-md text-ink-heading">{group.nome}</span>
                  <span className="tnum text-caption text-ink-mute">
                    {formatNumber(group.emissores.length)} emissor(es) · desde{' '}
                    {formatDate(group.desde)}
                  </span>
                </div>
                {canEdit ? (
                  <span className="flex gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setDialog({ group })}>
                      Editar
                    </Button>
                    {group.emissores.length === 0 ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={state.busy}
                        onClick={() => void end(group.id)}
                      >
                        Encerrar
                      </Button>
                    ) : null}
                  </span>
                ) : null}
              </div>
              {group.observacoes ? (
                <p className="text-body-md text-ink-secondary">{group.observacoes}</p>
              ) : null}
              {group.emissores.length === 0 ? (
                <p className="text-body-md text-ink-mute">Nenhum emissor neste grupo ainda.</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {group.emissores.map((issuer) => (
                    <li key={issuer.id}>
                      <button
                        type="button"
                        onClick={() => onOpenIssuer(issuer.id)}
                        className="flex w-full items-baseline justify-between gap-3 rounded px-1 py-0.5 text-left text-body-md hover:bg-canvas-soft"
                      >
                        <span className="text-ink">{issuer.nome ?? 'Sem nome'}</span>
                        <span className="tnum text-caption text-ink-mute">
                          {formatCnpj(issuer.cnpj)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {dialog ? (
        <GroupModal
          group={dialog.group}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}
