'use client';

import Link from 'next/link';

import { Card } from '@/shared/components/ui/Card';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { OperationSummary } from '../schemas/trading.schemas';
import { listOperations } from '../services/trading.service';
import { countOverdue, groupByStage } from '../utils/pipelineSnapshot';

const load = () => listOperations('situacao=em_andamento');

function OperationCard({ op }: { op: OperationSummary }) {
  const late = op.atividade?.atrasada === true;
  return (
    <li>
      <Link
        href={`/operacao/trading/operacoes/${op.id}`}
        className={cn(
          'flex flex-col gap-1 rounded-md border bg-canvas p-3 text-body-md hover:bg-canvas-soft',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          late ? 'border-overdue' : 'border-hairline'
        )}
      >
        <span className="flex flex-wrap items-center gap-2">
          <Pill>{op.lado_nome}</Pill>
          {late ? (
            <span className="inline-flex items-center rounded-full bg-overdue-subdued px-2 py-0.5 text-caption text-overdue">
              Atrasada
            </span>
          ) : null}
        </span>
        <span className="font-medium text-ink">{op.ativo}</span>
        <span className="truncate text-caption text-ink-mute">{op.fundo_nome}</span>
        <span className="tnum text-body-md text-ink-heading">{formatCurrency(op.valor)}</span>
        {op.atividade?.prazo ? (
          <span className={cn('tnum text-caption', late ? 'text-overdue' : 'text-ink-secondary')}>
            prazo {formatDate(op.atividade.prazo)}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

/**
 * Dashboard Geral › Operações: as operações em andamento, uma coluna por etapa da esteira, com a
 * contagem e a soma do valor de cada uma. As colunas rolam dentro do quadro, nunca a página.
 */
export function PipelineSnapshot() {
  const remote = useRemote('em_andamento', load);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={3} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const rows = remote.data.operacoes;
  const columns = groupByStage(rows);
  const overdue = countOverdue(rows);

  return (
    <Card
      title="Esteira de operações"
      description={
        <span className="tnum">
          {formatNumber(rows.length)} em andamento
          {overdue > 0 ? (
            <span className="text-overdue"> · {formatNumber(overdue)} atrasadas</span>
          ) : null}
        </span>
      }
      actions={
        <Link className="text-body-md text-primary underline" href="/operacao/trading/esteira">
          Abrir a esteira
        </Link>
      }
    >
      {rows.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhuma operação em andamento.</p>
      ) : (
        <div className="overflow-x-auto pb-2">
          <ol className="flex gap-4">
            {columns.map((col) => (
              <li key={col.id} className="flex w-60 shrink-0 flex-col gap-3">
                <div className="flex flex-col gap-0.5 border-b border-hairline pb-2">
                  <span className="micro-cap text-ink-mute">{col.label}</span>
                  <span className="tnum text-body-md text-ink-heading">
                    {formatNumber(col.items.length)}{' '}
                    {col.items.length === 1 ? 'operação' : 'operações'}
                    {col.items.length > 0 ? ` · ${formatCurrency(col.total)}` : ''}
                  </span>
                  {col.overdue > 0 ? (
                    <span className="tnum text-caption text-overdue">
                      {formatNumber(col.overdue)} atrasadas
                    </span>
                  ) : null}
                </div>
                {col.items.length === 0 ? (
                  <p className="text-caption text-ink-mute">—</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {col.items.map((op) => (
                      <OperationCard key={op.id} op={op} />
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </Card>
  );
}
