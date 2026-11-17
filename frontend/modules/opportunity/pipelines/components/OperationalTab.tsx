'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { Area, PipelineOptions } from '../schemas/pipeline.schemas';
import { listOperational, markOperational, unmarkOperational } from '../services/pipeline.service';

const loadList = (key: string) => listOperational(key.split('#')[0] as Area);

/**
 * Os fundos do Cadastro que a área opera (regra 1 do pacote: guarda-se só o fundo; o PL vem da
 * carteira mais recente, ao vivo). O fundo sem carteira entra no total como zero e é contado.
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
  const [error, setError] = useState<string | null>(null);
  const remote = useRemote(`${area}#${version}`, loadList);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const data = remote.data;
  const marked = new Set(data.fundos.map((f) => f.fundo_id));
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
            Marcar como operacionalizado
          </Button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-body-md text-destructive">
          {error}
        </p>
      ) : null}
      <DataTable
        caption="Fundos operacionalizados"
        rows={data.fundos}
        getRowKey={(row) => row.id}
        emptyMessage="Nenhum fundo marcado."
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
                formatCurrency(row.pl)
              ),
          },
          {
            key: 'data',
            header: 'Carteira de',
            numeric: true,
            render: (row) => formatDate(row.data_carteira),
          },
          {
            key: 'por',
            header: 'Marcado',
            render: (row) => (
              <span className="text-caption text-ink-mute">
                {row.marcado_por ?? 'sistema'} · {formatDate(row.marcado_em.slice(0, 10))}
              </span>
            ),
          },
          {
            key: 'acao',
            header: '',
            render: (row) =>
              canEdit ? (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Desmarcar ${row.fundo ?? 'fundo'}`}
                  onClick={() => void run(() => unmarkOperational(row.id))}
                >
                  Desmarcar
                </Button>
              ) : null,
          },
        ]}
      />
    </div>
  );
}
