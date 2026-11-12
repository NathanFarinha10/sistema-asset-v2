'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { BenchmarkRow } from '../schemas/performance.schemas';
import { endBenchmark, getBenchmarks } from '../services/performance.service';
import { classLabel, classesWithoutBenchmark, isCurrent } from '../utils/performance';

import { ProvisionalPill } from './AlertPill';

const loadBenchmarks = () => getBenchmarks();

/** Data e hora de um instante ISO, no fuso de São Paulo. */
function formatInstant(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface BenchmarksPaneProps {
  canEdit: boolean;
  version: number;
  onChanged: () => void;
}

/** Os benchmarks cadastrados e as classes que ainda usam o CDI provisório. */
export function BenchmarksPane({ canEdit, version, onChanged }: BenchmarksPaneProps) {
  const remote = useRemote(`benchmarks#${version}`, loadBenchmarks);
  const catalog = useLastReady(remote);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!catalog && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!catalog) return <LoadingSkeleton variant="table" rows={6} />;

  const without = classesWithoutBenchmark(catalog.classes, catalog.benchmarks);

  const end = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await endBenchmark(id);
      setConfirming(null);
      onChanged();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'O benchmark não foi encerrado.');
    } finally {
      setBusy(false);
    }
  };

  const columns: DataTableColumn<BenchmarkRow>[] = [
    {
      key: 'classe',
      header: 'Fundo › classe',
      render: (row: BenchmarkRow) => classLabel(row.fundo, row.classe),
    },
    { key: 'nome', header: 'Benchmark', render: (row: BenchmarkRow) => row.nome },
    {
      key: 'vigencia',
      header: 'Vigente',
      numeric: true,
      render: (row: BenchmarkRow) =>
        `${formatDate(row.vigente_desde)} – ${row.vigente_ate ? formatDate(row.vigente_ate) : 'hoje'}`,
    },
    { key: 'origem', header: 'Origem', render: (row: BenchmarkRow) => row.origem },
    {
      key: 'quem',
      header: 'Cadastrado por',
      render: (row: BenchmarkRow) => (
        <span className="flex flex-col">
          <span>{row.cadastrado_por}</span>
          <span className="tnum text-caption text-ink-mute">
            {formatInstant(row.cadastrado_em)}
          </span>
        </span>
      ),
    },
    ...(canEdit
      ? [
          {
            key: 'acao',
            header: 'Ação',
            render: (row: BenchmarkRow) => {
              if (!isCurrent(row)) return null;
              if (confirming === row.id) {
                return (
                  <span className="flex gap-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void end(row.id)}
                    >
                      {busy ? 'Encerrando…' : 'Confirmar encerramento'}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                      Cancelar
                    </Button>
                  </span>
                );
              }
              return (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Encerrar o benchmark ${row.nome}`}
                  onClick={() => setConfirming(row.id)}
                >
                  Encerrar
                </Button>
              );
            },
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <p className="text-body-md text-ink-secondary">
        O spread capitaliza por dia útil, em base 252. O % do CDI aplica o percentual sobre a taxa
        de cada dia. O IPCA é o do próprio mês, pro rata; no mês ainda não publicado, a comparação
        para no último mês publicado.
      </p>

      {error ? (
        <p role="alert" className="text-body-md text-destructive">
          {error}
        </p>
      ) : null}

      <DataTable<BenchmarkRow>
        caption="Benchmarks cadastrados por classe"
        rows={catalog.benchmarks}
        getRowKey={(row) => row.id}
        emptyMessage="Nenhum benchmark cadastrado."
        columns={columns}
      />

      <section aria-label="Classes sem benchmark" className="flex flex-col gap-3">
        <h3 className="text-heading-md text-ink-heading">Classes sem benchmark vigente</h3>
        {without.length === 0 ? (
          <EmptyState title="Todas as classes têm benchmark">
            Nenhuma classe depende do CDI provisório.
          </EmptyState>
        ) : (
          <>
            <p className="flex flex-wrap items-center gap-2 text-caption text-ink-mute">
              Comparadas com o CDI <ProvisionalPill />
            </p>
            <ul className="flex flex-col gap-1 text-body-md text-ink">
              {without.map((row) => (
                <li key={row.classe_id}>{classLabel(row.fundo, row.classe)}</li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
