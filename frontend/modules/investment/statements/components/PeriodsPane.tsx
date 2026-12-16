'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type { Assignment, PeriodRow } from '../schemas/statements.schemas';
import { listPeriods, startEntry } from '../services/statements.service';
import { monthLabel, PERIOD_STATUS_LABELS } from '../utils/statements';

/** A chave leva a subclasse e a versão: `<subclasse>#<n>`. */
const loadPeriods = (key: string) => listPeriods(key.split('#')[0] ?? '');

export interface PeriodsPaneProps {
  classId: string;
  assignment: Assignment;
  canWrite: boolean;
  version: number;
  onOpen: (period: string) => void;
  onGoToTemplates: () => void;
}

/**
 * As competências da subclasse, da mais nova para a mais antiga, com o status da apuração de cada
 * uma. Abrir uma apuração existente ou iniciar a do mês (com o modelo que vale para a subclasse).
 */
export function PeriodsPane({
  classId,
  assignment,
  canWrite,
  version,
  onOpen,
  onGoToTemplates,
}: PeriodsPaneProps) {
  const remote = useRemote(`${classId}#${version}`, loadPeriods);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return <LoadingSkeleton variant="table" rows={6} />;

  const start = async (period: string) => {
    setBusy(period);
    setError(null);
    try {
      await startEntry(classId, period);
      onOpen(period);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'A apuração não foi iniciada.');
      setBusy(null);
    }
  };

  return (
    <section aria-label="Competências da subclasse" className="flex flex-col gap-4">
      {assignment === null ? (
        <EmptyState title="Esta subclasse ainda não tem modelo de demonstração">
          <span className="flex flex-col items-center gap-3">
            Escolha o modelo que a subclasse usa para poder apurar os meses.
            <Button variant="secondary" onClick={onGoToTemplates}>
              Escolher o modelo
            </Button>
          </span>
        </EmptyState>
      ) : null}
      {error ? (
        <p role="alert" className="text-body-md text-destructive">
          {error}
        </p>
      ) : null}
      <DataTable<PeriodRow>
        caption="Competências e a situação da apuração de cada uma"
        rows={remote.data}
        getRowKey={(row) => row.competencia}
        maxHeight={520}
        emptyMessage="Nenhuma competência com carteira ou apuração."
        onRowClick={(row) => {
          if (row.status !== 'sem_apuracao') onOpen(row.competencia);
        }}
        columns={[
          {
            key: 'competencia',
            header: 'Competência',
            render: (row) => monthLabel(row.competencia),
          },
          {
            key: 'status',
            header: 'Situação',
            render: (row) => (
              <span className="flex flex-wrap items-center gap-2">
                {row.status === 'fechado' ? (
                  <Pill tone="gold">{PERIOD_STATUS_LABELS[row.status]}</Pill>
                ) : (
                  <Pill tone={row.status === 'rascunho' ? 'neutral' : 'tag'}>
                    {PERIOD_STATUS_LABELS[row.status]}
                  </Pill>
                )}
                {row.origem === 'sistema_anterior' ? (
                  <Pill tone="tag">migrada do sistema anterior</Pill>
                ) : null}
              </span>
            ),
          },
          {
            key: 'carteira',
            header: 'Carteira publicada',
            render: (row) => (row.tem_carteira ? 'Sim' : 'Não'),
          },
          {
            key: 'atualizado',
            header: 'Atualizada em',
            numeric: true,
            render: (row) => (row.atualizado_em ? formatDate(row.atualizado_em) : null),
          },
          { key: 'por', header: 'Por', render: (row) => row.atualizado_por },
          {
            key: 'acao',
            header: '',
            width: '140px',
            render: (row) =>
              row.status === 'sem_apuracao' ? (
                canWrite && assignment !== null ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy !== null}
                    onClick={(event) => {
                      event.stopPropagation();
                      void start(row.competencia);
                    }}
                  >
                    {busy === row.competencia ? 'Iniciando…' : 'Iniciar apuração'}
                  </Button>
                ) : null
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpen(row.competencia);
                  }}
                >
                  Abrir
                </Button>
              ),
          },
        ]}
      />
    </section>
  );
}
