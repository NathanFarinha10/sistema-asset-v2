'use client';

import { Paperclip } from 'lucide-react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { QueueItem } from '../schemas/queue.schemas';
import { label, ORIGIN_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '../types/queue.types';
import { taskCodeLabel } from '../utils/taskFilters';

export interface QueueItemTableProps {
  items: QueueItem[];
  caption: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
  /** Mostra a coluna de área (na lista de pendências, que junta todas as áreas). */
  showArea?: boolean;
  emptyMessage?: string;
}

/**
 * Itens da fila na ordem em que alguém deveria puxar (a API já ordena): prioridade, prazo e
 * chegada. Atraso em terracota: é prazo vencido, não erro.
 */
export function QueueItemTable({
  items,
  caption,
  selectedId,
  onOpen,
  showArea = false,
  emptyMessage,
}: QueueItemTableProps) {
  return (
    <DataTable
      caption={caption}
      rows={items}
      getRowKey={(row) => row.id}
      selectedKey={selectedId ?? undefined}
      onRowClick={(row) => onOpen(row.id)}
      emptyMessage={emptyMessage}
      maxHeight={560}
      columns={[
        // O código sistêmico (27/11/2026): identifica o item na busca, nas conversas e nas análises.
        {
          key: 'codigo',
          header: 'Código',
          numeric: true,
          render: (row) => <span className="text-ink-secondary">{taskCodeLabel(row.codigo)}</span>,
        },
        {
          key: 'item',
          header: 'Item',
          render: (row) => (
            <span className="flex flex-col">
              <span className="flex items-center gap-2 text-ink">
                {row.titulo}
                {row.qtd_documentos > 0 ? (
                  <span
                    className="tnum inline-flex items-center gap-1 text-caption text-ink-mute"
                    title={`${row.qtd_documentos} documento(s) anexado(s)`}
                  >
                    <Paperclip size={12} aria-hidden />
                    <span aria-label={`${row.qtd_documentos} documento(s) anexado(s)`}>
                      {formatNumber(row.qtd_documentos)}
                    </span>
                  </span>
                ) : null}
              </span>
              {row.assunto.rotulo ? (
                <span className="text-caption text-ink-mute">{row.assunto.rotulo}</span>
              ) : null}
              {row.mesas.length > 0 ? (
                <span className="mt-1 flex flex-wrap gap-1" aria-label="Mesas">
                  {row.mesas.map((desk) => (
                    <Pill key={desk.slug} tone="tag">
                      {desk.nome}
                    </Pill>
                  ))}
                </span>
              ) : null}
            </span>
          ),
        },
        // A origem é coluna própria (pedido de 27/11/2026), e não mais a linha sob o título.
        { key: 'origem', header: 'Origem', render: (row) => label(ORIGIN_LABELS, row.origem) },
        ...(showArea
          ? [{ key: 'area', header: 'Área', render: (row: QueueItem) => row.area_nome ?? '—' }]
          : []),
        {
          key: 'prioridade',
          header: 'Prioridade',
          render: (row) => label(PRIORITY_LABELS, row.prioridade),
        },
        {
          key: 'prazo',
          header: 'Prazo',
          numeric: true,
          render: (row) =>
            row.prazo ? (
              <span className={row.atrasado ? 'text-overdue' : undefined}>
                {formatDate(row.prazo)}
                {row.atrasado ? ' · atrasado' : ''}
              </span>
            ) : null,
        },
        {
          key: 'espera',
          header: 'Espera',
          numeric: true,
          render: (row) => (row.espera_dias === null ? null : `${formatNumber(row.espera_dias)} d`),
        },
        {
          key: 'responsavel',
          header: 'Com',
          render: (row) => row.responsavel?.nome ?? null,
        },
        {
          key: 'situacao',
          header: 'Situação',
          render: (row) => label(STATUS_LABELS, row.situacao),
        },
      ]}
    />
  );
}
