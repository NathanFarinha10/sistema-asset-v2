'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatPercent } from '@/shared/utils/format';

import type { PipelineOptions } from '../schemas/pipeline.schemas';
import { createTarget, endTarget, listTargets } from '../services/pipeline.service';
import { parseAmount } from '../utils/pipelineView';

const loadTargets = () => listTargets();

/**
 * A captação dos fundos abertos contra a meta: o PL de hoje (carteira mais recente) sobre a meta
 * do fundo ou da classe. No sistema anterior, o "PL" vinha de uma planilha no navegador.
 */
export function TargetsTab({ options, canEdit }: { options: PipelineOptions; canEdit: boolean }) {
  const [version, setVersion] = useState(0);
  const [fundId, setFundId] = useState('');
  const [classId, setClassId] = useState('');
  const [target, setTarget] = useState('');
  const [due, setDue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const remote = useRemote(`metas#${version}`, loadTargets);
  const classes = options.fundos.find((f) => f.id === fundId)?.classes ?? [];
  const run = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    }
  };
  const add = () => {
    const value = parseAmount(target);
    if (!fundId || value === null || value <= 0) {
      setError('Escolha o fundo e informe a meta em reais.');
      return;
    }
    void run(async () => {
      await createTarget({
        fundo_id: fundId,
        classe_id: classId || null,
        meta: value,
        prazo: due || null,
      });
      setTarget('');
      setDue('');
    });
  };
  return (
    <div className="flex flex-col gap-6">
      {canEdit ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Fundo" className="w-64">
            <Select
              value={fundId}
              onChange={(event) => {
                setFundId(event.target.value);
                setClassId('');
              }}
            >
              <option value="">Escolha</option>
              {options.fundos.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Classe" className="w-56">
            <Select value={classId} onChange={(event) => setClassId(event.target.value)}>
              <option value="">O fundo inteiro</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Meta (R$)" className="w-44">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            />
          </Field>
          <Field label="Prazo" className="w-44">
            <DateInput value={due} onChange={(event) => setDue(event.target.value)} />
          </Field>
          <Button variant="primary" onClick={add}>
            Nova meta
          </Button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-body-md text-destructive">
          {error}
        </p>
      ) : null}
      {!remote || remote.status === 'loading' ? <LoadingSkeleton variant="table" rows={4} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {remote?.status === 'ready' ? (
        <DataTable
          caption="Metas de captação"
          rows={remote.data.metas}
          getRowKey={(row) => row.id}
          emptyMessage="Nenhuma meta definida."
          columns={[
            {
              key: 'fundo',
              header: 'Fundo',
              render: (row) => (
                <span>
                  {row.fundo ?? row.fundo_id}
                  {row.classe ? (
                    <span className="ml-2 text-caption text-ink-mute">{row.classe.nome}</span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'meta',
              header: 'Meta',
              numeric: true,
              render: (row) => formatCurrency(row.meta),
            },
            {
              key: 'pl',
              header: 'PL de hoje',
              numeric: true,
              render: (row) =>
                row.pl_atual === null ? (
                  <span className="text-overdue">Sem carteira</span>
                ) : (
                  formatCurrency(row.pl_atual)
                ),
            },
            {
              key: 'cob',
              header: 'Cobertura',
              render: (row) =>
                row.cobertura === null ? (
                  '—'
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="block h-2 w-24 overflow-hidden rounded-full bg-canvas-soft">
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, Math.max(0, row.cobertura * 100))}%` }}
                      />
                    </span>
                    <span className="tnum">{formatPercent(row.cobertura, 1)}</span>
                  </span>
                ),
            },
            {
              key: 'falta',
              header: 'Falta',
              numeric: true,
              render: (row) => (row.falta === null ? '—' : formatCurrency(Math.max(0, row.falta))),
            },
            {
              key: 'prazo',
              header: 'Prazo',
              numeric: true,
              render: (row) => formatDate(row.prazo),
            },
            {
              key: 'acao',
              header: '',
              render: (row) =>
                canEdit ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Encerrar a meta de ${row.fundo ?? 'fundo'}`}
                    onClick={() => void run(() => endTarget(row.id))}
                  >
                    Encerrar
                  </Button>
                ) : null,
            },
          ]}
        />
      ) : null}
    </div>
  );
}
