'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { formatDate } from '@/shared/utils/format';

import type {
  ReconciliationClass,
  ReconciliationOverview,
} from '../schemas/reconciliation.schemas';
import { checkFiles } from '../services/reconciliation.service';
import {
  classLabel,
  fileCheckSummary,
  formatInstant,
  investigationHref,
  policyTexts,
} from '../utils/reconciliation';

import { RunModal } from './RunModal';

export interface ClassesViewProps {
  overview: ReconciliationOverview;
  canWrite: boolean;
  /** Uma execução ou conferência terminou: a visão recarrega. */
  onChanged: () => void;
}

/** A visão Classes: onde o livro já abriu, a última execução e a política de tolerância. */
export function ClassesView({ overview, canWrite, onChanged }: ClassesViewProps) {
  const pathname = usePathname();
  const [run, setRun] = useState<{ classId: string } | null>(null);
  const [check, setCheck] = useState<{
    busy: boolean;
    error: string | null;
    result: string | null;
  }>({ busy: false, error: null, result: null });

  const withBook = overview.classes.filter((row) => row.livro_desde !== null);
  const policy = policyTexts(overview.politica);

  const verifyFiles = async () => {
    setCheck({ busy: true, error: null, result: null });
    try {
      const result = await checkFiles();
      setCheck({ busy: false, error: null, result: fileCheckSummary(result) });
      onChanged();
    } catch (error) {
      setCheck({
        busy: false,
        result: null,
        error: error instanceof Error ? error.message : 'A conferência dos arquivos não rodou.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {canWrite ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            disabled={withBook.length === 0}
            onClick={() => setRun({ classId: '' })}
          >
            Reconciliar
          </Button>
          <Button variant="secondary" disabled={check.busy} onClick={() => void verifyFiles()}>
            {check.busy ? 'Conferindo…' : 'Conferir arquivos'}
          </Button>
          {check.result ? (
            <p role="status" className="tnum text-body-md text-ink-secondary">
              {check.result}
            </p>
          ) : null}
          {check.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {check.error}
            </p>
          ) : null}
        </div>
      ) : null}

      <DataTable<ReconciliationClass>
        caption="Classes e a última reconciliação de cada uma"
        rows={overview.classes}
        getRowKey={(row) => row.classe_id}
        emptyMessage="Nenhuma classe cadastrada."
        columns={[
          {
            key: 'classe',
            header: 'Fundo › classe',
            render: (row) => classLabel(row.fundo, row.classe),
          },
          {
            key: 'livro',
            header: 'Livro desde',
            numeric: true,
            render: (row) =>
              row.livro_desde ? (
                formatDate(row.livro_desde)
              ) : (
                <span className="text-ink-mute">livro não aberto</span>
              ),
          },
          {
            key: 'carteira',
            header: 'Última carteira do administrador',
            numeric: true,
            render: (row) => formatDate(row.ultima_carteira),
          },
          {
            key: 'execucao',
            header: 'Última execução',
            numeric: true,
            render: (row) =>
              row.ultima_execucao ? (
                <span className="flex flex-col items-end">
                  <span>
                    {formatDate(row.ultima_execucao.data)} · {row.ultima_execucao.quebras} quebras
                  </span>
                  <span className="text-caption text-ink-mute">
                    {formatInstant(row.ultima_execucao.em)}
                  </span>
                </span>
              ) : (
                <span className="text-ink-mute">nunca rodou</span>
              ),
          },
          { key: 'abertas', header: 'Abertas', numeric: true, render: (row) => row.abertas },
          {
            key: 'justificadas',
            header: 'Justificadas',
            numeric: true,
            render: (row) => row.justificadas,
          },
          {
            key: 'acoes',
            header: '',
            render: (row) => (
              <span className="flex items-center justify-end gap-2">
                {canWrite && row.livro_desde ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setRun({ classId: row.classe_id })}
                  >
                    Reconciliar
                  </Button>
                ) : null}
                <Link
                  className="text-body-md text-primary underline-offset-2 hover:underline"
                  href={investigationHref(pathname, row.classe_id, row.ultima_carteira)}
                >
                  Investigar
                </Link>
              </span>
            ),
          },
        ]}
      />

      <aside
        aria-label="Política de tolerância"
        className="rounded-md border border-hairline px-4 py-3 text-caption text-ink-mute"
      >
        <p>
          Tolerâncias do motor, versão <span className="tnum">{overview.versao}</span>: quantidade{' '}
          <span className="tnum">{policy.quantity}</span> e preço{' '}
          <span className="tnum">{policy.price}</span> em fração relativa; valores{' '}
          <span className="tnum">{policy.value}</span>; cota{' '}
          <span className="tnum">{policy.quota}</span>.
        </p>
      </aside>

      {run ? (
        <RunModal
          classes={withBook}
          initialClassId={run.classId}
          onClose={() => setRun(null)}
          onDone={onChanged}
        />
      ) : null}
    </div>
  );
}
