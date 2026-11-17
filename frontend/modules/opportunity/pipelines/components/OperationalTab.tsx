'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Modal } from '@/shared/components/ui/Modal';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatPercent } from '@/shared/utils/format';

import type { Area, OperationalList, PipelineOptions } from '../schemas/pipeline.schemas';
import {
  createTarget,
  endTarget,
  listOperational,
  markOperational,
  unmarkOperational,
} from '../services/pipeline.service';
import { parseAmount } from '../utils/pipelineView';

const loadList = (key: string) => listOperational(key.split('#')[0] as Area);

type Row = OperationalList['fundos'][number];

function TargetModal({
  row,
  onClose,
  onSaved,
}: {
  row: Row;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const save = async () => {
    const value = parseAmount(amount);
    if (value === null || value <= 0) {
      setState({ busy: false, error: 'Meta: informe o valor em reais.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      if (row.meta) await endTarget(row.meta.id);
      await createTarget({
        fundo_id: row.fundo_id,
        classe_id: null,
        meta: value,
        prazo: due || null,
      });
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A meta não foi salva.',
      });
    }
  };
  return (
    <Modal
      title={row.meta ? 'Trocar a meta de captação' : 'Definir a meta de captação'}
      subtitle={row.fundo ?? undefined}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {row.meta ? (
          <p className="text-body-md text-ink-secondary">
            A meta atual (<span className="tnum">{formatCurrency(row.meta.valor)}</span>) é
            encerrada e fica no histórico.
          </p>
        ) : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Meta (R$)">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </Field>
          <Field label="Prazo">
            <DateInput value={due} onChange={(event) => setDue(event.target.value)} />
          </Field>
        </div>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/**
 * Os fundos do Cadastro que a área opera, com a captação contra a meta na mesma linha (regra 1
 * do pacote: guarda-se só o fundo; o PL vem da carteira mais recente, ao vivo). Investment
 * Solutions e Fundos Discricionários usam a mesma aba (pedido do usuário de 17/11/2026).
 */
export function OperationalTab({
  area,
  options,
  canEdit,
}: {
  area: Area;
  options: PipelineOptions;
  canEdit: boolean;
}) {
  const [version, setVersion] = useState(0);
  const [fundId, setFundId] = useState('');
  const [notes, setNotes] = useState('');
  const [editing, setEditing] = useState<Row | null>(null);
  const [error, setError] = useState<string | null>(null);
  const remote = useRemote(`${area}#${version}`, loadList);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const data = remote.data;
  const marked = new Set(data.fundos.map((f) => f.fundo_id));
  const withTarget = data.fundos.filter((f) => f.meta !== null);
  const run = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    }
  };
  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          {
            label: 'PL operado',
            value: formatCurrency(data.pl_total),
            context:
              data.sem_carteira > 0
                ? `${data.sem_carteira} fundo(s) sem carteira ficam fora do total`
                : 'da carteira mais recente de cada classe',
          },
          { label: 'Fundos', value: String(data.fundos.length) },
          { label: 'Com meta de captação', value: String(withTarget.length) },
        ]}
      />
      {canEdit ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Fundo do Cadastro" className="w-72">
            <Select value={fundId} onChange={(event) => setFundId(event.target.value)}>
              <option value="">Escolha</option>
              {options.fundos
                .filter((f) => !marked.has(f.id))
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Observação" className="w-72">
            <TextInput value={notes} onChange={(event) => setNotes(event.target.value)} />
          </Field>
          <Button
            variant="primary"
            disabled={!fundId}
            onClick={() =>
              void run(async () => {
                await markOperational(area, fundId, notes);
                setFundId('');
                setNotes('');
              })
            }
          >
            Incluir fundo operado
          </Button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-body-md text-destructive">
          {error}
        </p>
      ) : null}
      <DataTable
        caption="Fundos operados"
        rows={data.fundos}
        getRowKey={(row) => row.id}
        emptyMessage="Nenhum fundo incluído."
        columns={[
          { key: 'fundo', header: 'Fundo', render: (row) => row.fundo ?? row.fundo_id },
          {
            key: 'pl',
            header: 'PL',
            numeric: true,
            render: (row) =>
              row.pl === null ? (
                <span className="text-overdue">Sem carteira</span>
              ) : (
                <span>
                  {formatCurrency(row.pl)}
                  <span className="block text-caption text-ink-mute">
                    {formatDate(row.data_carteira)}
                  </span>
                </span>
              ),
          },
          {
            key: 'meta',
            header: 'Meta',
            numeric: true,
            render: (row) =>
              row.meta ? (
                <span>
                  {formatCurrency(row.meta.valor)}
                  {row.meta.prazo ? (
                    <span className="block text-caption text-ink-mute">
                      até {formatDate(row.meta.prazo)}
                    </span>
                  ) : null}
                </span>
              ) : (
                <span className="text-ink-mute">—</span>
              ),
          },
          {
            key: 'cob',
            header: 'Cobertura',
            render: (row) =>
              row.meta?.cobertura == null ? (
                <span className="text-ink-mute">—</span>
              ) : (
                <span className="flex items-center gap-2">
                  <span className="block h-2 w-24 overflow-hidden rounded-full bg-canvas-soft">
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{
                        width: `${Math.min(100, Math.max(0, row.meta.cobertura * 100))}%`,
                      }}
                    />
                  </span>
                  <span className="tnum">{formatPercent(row.meta.cobertura, 1)}</span>
                </span>
              ),
          },
          {
            key: 'falta',
            header: 'Falta',
            numeric: true,
            render: (row) =>
              row.meta?.falta == null ? (
                <span className="text-ink-mute">—</span>
              ) : (
                formatCurrency(Math.max(0, row.meta.falta))
              ),
          },
          {
            key: 'acao',
            header: '',
            render: (row) =>
              canEdit ? (
                <span className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(row)}>
                    {row.meta ? 'Trocar meta' : 'Definir meta'}
                  </Button>
                  {row.meta ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Encerrar a meta de ${row.fundo ?? 'fundo'}`}
                      onClick={() => {
                        const id = row.meta?.id;
                        if (id) void run(() => endTarget(id));
                      }}
                    >
                      Encerrar meta
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Tirar ${row.fundo ?? 'fundo'} dos fundos operados`}
                    onClick={() => void run(() => unmarkOperational(row.id))}
                  >
                    Tirar
                  </Button>
                </span>
              ) : null,
          },
        ]}
      />
      {editing ? (
        <TargetModal
          key={editing.id}
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
    </div>
  );
}
