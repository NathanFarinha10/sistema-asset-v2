'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import type { AccessPolicy } from '../schemas/access.schemas';
import { getPolicy, restoreRole } from '../services/access.service';
import { adjustedRoles, type CellState } from '../utils/accessMatrix';

export interface MatrixRow {
  id: string;
  label: string;
  /** Linha pequena sob o nome (a seção da página). */
  caption?: string;
}

/** Uma célula: marcar muda na hora. O selo dourado mostra o que o Administrador ajustou. */
function MatrixCell({
  state,
  locked,
  busy,
  label,
  onChange,
}: {
  state: CellState;
  locked: boolean;
  busy: boolean;
  label: string;
  onChange: (wanted: boolean) => void;
}) {
  const text = state.on ? 'Permitido' : 'Não';
  return (
    <label className="inline-flex items-center gap-2 text-body-md">
      <input
        type="checkbox"
        className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-primary"
        checked={state.on}
        disabled={locked || busy}
        aria-label={label}
        onChange={(event) => onChange(event.target.checked)}
      />
      {state.adjusted ? (
        <Pill tone="gold">{state.on ? 'Permitido' : 'Retirado'}</Pill>
      ) : (
        <span className={state.on ? 'text-success' : 'text-ink-mute'}>{text}</span>
      )}
    </label>
  );
}

/** Restaura o padrão do código de um papel: apaga os ajustes de edição e de visualização dele. */
function RestoreRole({
  policy,
  busy,
  onRestore,
}: {
  policy: AccessPolicy;
  busy: boolean;
  onRestore: (role: string) => void;
}) {
  const adjusted = adjustedRoles(policy);
  const [choice, setChoice] = useState('');
  const role = adjusted.includes(choice) ? choice : (adjusted[0] ?? '');
  if (adjusted.length === 0) return null;
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field label="Restaurar o padrão de um papel">
        <Select value={role} onChange={(event) => setChoice(event.target.value)}>
          {adjusted.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </Field>
      <Button variant="secondary" disabled={busy || !role} onClick={() => onRestore(role)}>
        Restaurar padrão
      </Button>
    </div>
  );
}

const loadPolicy = () => getPolicy();

const cellKey = (rowId: string, role: string) => `${rowId}|${role}`;

/**
 * A matriz papel × (capacidade ou página). Abre bloqueada, só para ler; "Editar" libera as
 * marcações, que ficam em rascunho até "Salvar" (ou "Cancelar" descarta). A API guarda só o que
 * difere do padrão do código. Administrador e Desenvolvimento não se editam.
 */
export function RoleMatrix({
  caption,
  firstHeader,
  rowsOf,
  cellOf,
  onToggle,
}: {
  caption: string;
  firstHeader: string;
  rowsOf: (policy: AccessPolicy) => MatrixRow[];
  cellOf: (policy: AccessPolicy, rowId: string, role: string) => CellState;
  onToggle: (
    rowId: string,
    role: string,
    wanted: boolean,
    state: CellState
  ) => Promise<AccessPolicy>;
}) {
  const remote = useRemote('politica', loadPolicy);
  const [latest, setLatest] = useState<AccessPolicy | null>(null);
  const [editing, setEditing] = useState(false);
  // O rascunho: só as células que mudaram em relação ao que está salvo.
  const [draft, setDraft] = useState<Map<string, { rowId: string; role: string; wanted: boolean }>>(
    new Map()
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const policy = latest ?? (remote?.status === 'ready' ? remote.data : null);

  if (remote?.status === 'error' && !policy) {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!policy) return <LoadingSkeleton variant="table" rows={8} />;
  const rows = rowsOf(policy);
  if (rows.length === 0) return <EmptyState title="Nada para mostrar" />;

  /** O que a célula mostra: o rascunho por cima do que está salvo. */
  const shown = (rowId: string, role: string): CellState => {
    const saved = cellOf(policy, rowId, role);
    const change = draft.get(cellKey(rowId, role));
    if (!change) return saved;
    return {
      on: change.wanted,
      byDefault: saved.byDefault,
      adjusted: change.wanted !== saved.byDefault,
    };
  };

  const toggle = (rowId: string, role: string, wanted: boolean) => {
    const next = new Map(draft);
    const key = cellKey(rowId, role);
    if (cellOf(policy, rowId, role).on === wanted) next.delete(key);
    else next.set(key, { rowId, role, wanted });
    setDraft(next);
  };

  const cancel = () => {
    setDraft(new Map());
    setError(null);
    setEditing(false);
  };

  /** Grava o rascunho, uma célula por vez; se uma falha, para e deixa o resto em rascunho. */
  const save = async () => {
    setBusy(true);
    setError(null);
    let current = policy;
    const remaining = new Map(draft);
    try {
      for (const [key, change] of draft) {
        const state = cellOf(current, change.rowId, change.role);
        current = await onToggle(change.rowId, change.role, change.wanted, state);
        remaining.delete(key);
      }
      setLatest(current);
      setDraft(new Map());
      setEditing(false);
    } catch (failure) {
      setLatest(current);
      setDraft(remaining);
      setError(failure instanceof Error ? failure.message : 'A alteração falhou.');
    } finally {
      setBusy(false);
    }
  };

  const restore = async (role: string) => {
    setBusy(true);
    setError(null);
    try {
      setLatest(await restoreRole(role));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'A alteração falhou.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {editing && draft.size === 0 ? (
          <RestoreRole policy={policy} busy={busy} onRestore={(role) => void restore(role)} />
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-2">
          {editing ? (
            <>
              <Button variant="ghost" disabled={busy} onClick={cancel}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                disabled={busy || draft.size === 0}
                onClick={() => void save()}
              >
                {busy ? 'Salvando…' : 'Salvar'}
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Editar
            </Button>
          )}
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-body-md text-destructive">
          {error}
        </p>
      ) : null}
      <DataTable
        caption={caption}
        rows={rows}
        getRowKey={(row) => row.id}
        density="dense"
        columns={[
          {
            key: 'linha',
            header: firstHeader,
            render: (row): ReactNode => (
              <span className="flex flex-col">
                <span>{row.label}</span>
                {row.caption ? (
                  <span className="text-caption text-ink-mute">{row.caption}</span>
                ) : null}
              </span>
            ),
          },
          ...policy.papeis.map((role) => ({
            key: role.nome,
            header: role.nome,
            render: (row: MatrixRow) => (
              <MatrixCell
                state={shown(row.id, role.nome)}
                locked={role.travado || !editing}
                busy={busy}
                label={`${role.nome}: ${row.label}`}
                onChange={(wanted) => toggle(row.id, role.nome, wanted)}
              />
            ),
          })),
        ]}
      />
    </div>
  );
}
