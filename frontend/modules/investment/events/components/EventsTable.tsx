'use client';

import Link from 'next/link';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { QuotaEvent } from '../schemas/events.schemas';
import {
  APPROVALS_ROUTE,
  annulState,
  factorLabel,
  formatInstant,
  formatPrecise,
} from '../utils/events';

export interface EventsTableProps {
  events: QuotaEvent[];
  canWrite: boolean;
  emptyMessage: string;
  onEdit: (event: QuotaEvent) => void;
  /** Excluir é anular: o evento continua no histórico, marcado como anulado. */
  onDelete: (event: QuotaEvent) => void;
}

function annulledText(event: QuotaEvent): string {
  const by = event.anulado_por ? ` por ${event.anulado_por}` : '';
  const why = event.motivo_da_anulacao ? `: ${event.motivo_da_anulacao}` : '';
  return `Anulado em ${formatInstant(event.anulado_em)}${by}${why}`;
}

/** Os eventos da subclasse, ativos ou anulados, com as ações de editar e excluir. */
export function EventsTable({
  events,
  canWrite,
  emptyMessage,
  onEdit,
  onDelete,
}: EventsTableProps) {
  return (
    <DataTable<QuotaEvent>
      caption="Eventos de cota da subclasse"
      rows={events}
      getRowKey={(row) => row.id}
      maxHeight={480}
      emptyMessage={emptyMessage}
      columns={[
        { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
        { key: 'tipo', header: 'Tipo', render: (row) => row.tipo_nome },
        {
          key: 'total',
          header: 'Valor total',
          numeric: true,
          render: (row) => (row.tipo === 'grupamento' ? null : formatCurrency(row.valor_total)),
        },
        {
          key: 'cota',
          header: 'Valor por cota ou fator',
          numeric: true,
          render: (row) =>
            row.tipo === 'grupamento' ? factorLabel(row.fator) : formatPrecise(row.valor_por_cota),
        },
        { key: 'nota', header: 'Nota', render: (row) => row.nota },
        {
          key: 'acao',
          header: '',
          render: (row) => {
            const state = annulState(row, canWrite);
            if (state === 'annulled') {
              return <span className="text-caption text-ink-mute">{annulledText(row)}</span>;
            }
            if (state === 'pending') {
              return (
                <span className="flex flex-col items-start text-caption text-ink-mute">
                  aguardando aprovação
                  <Link
                    href={APPROVALS_ROUTE}
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    Abrir Aprovações
                  </Link>
                </span>
              );
            }
            if (state === 'can') {
              return (
                <span className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Editar o evento de ${formatDate(row.data)}`}
                    onClick={() => onEdit(row)}
                  >
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Excluir o evento de ${formatDate(row.data)}`}
                    onClick={() => onDelete(row)}
                  >
                    Excluir
                  </Button>
                </span>
              );
            }
            return null;
          },
        },
      ]}
    />
  );
}
