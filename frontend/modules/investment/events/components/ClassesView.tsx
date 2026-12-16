'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { formatCurrency, formatDate, formatNumber, formatPercent } from '@/shared/utils/format';

import type { EventsClass, EventsOverview } from '../schemas/events.schemas';
import { classLabel, metricSeal } from '../utils/events';

import { AlertPill } from './AlertPill';

export interface ClassesViewProps {
  overview: EventsOverview;
  /** Abre a subclasse (`?subclasse=<id>`). */
  onOpen: (classId: string) => void;
}

/** A visão Subclasses: o efeito dos eventos no retorno de cada subclasse e o que falta olhar. */
export function ClassesView({ overview, onOpen }: ClassesViewProps) {
  const adjustedSeal = metricSeal(overview.metricas, 'retorno_ajustado_por_eventos', 'managerial');

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body-md text-ink-secondary">
        O retorno ajustado é o da série inteira da subclasse, com os eventos registrados. A queda da
        cota nunca vira evento sozinha.
      </p>

      <DataTable<EventsClass>
        caption="Subclasses, eventos de cota registrados e o retorno com e sem eles"
        rows={overview.classes}
        getRowKey={(row) => row.classe_id}
        onRowClick={(row) => onOpen(row.classe_id)}
        emptyMessage="Nenhuma subclasse cadastrada."
        columns={[
          {
            key: 'classe',
            header: 'Fundo › subclasse',
            render: (row) => classLabel(row.fundo, row.classe),
          },
          {
            key: 'periodo',
            header: 'Período da série',
            numeric: true,
            render: (row) =>
              row.primeira_carteira && row.ultima_carteira ? (
                <span className="flex flex-col items-end">
                  <span>
                    {formatDate(row.primeira_carteira)} – {formatDate(row.ultima_carteira)}
                  </span>
                  <span className="text-caption text-ink-mute">
                    {formatNumber(row.carteiras)} carteiras
                  </span>
                </span>
              ) : (
                <span className="text-ink-mute">sem série</span>
              ),
          },
          {
            key: 'eventos',
            header: 'Eventos',
            numeric: true,
            render: (row) => (
              <span className="flex flex-col items-end">
                <span>{formatNumber(row.eventos)}</span>
                {row.sem_segundo_olho > 0 ? (
                  <span className="text-caption text-ink-mute">
                    {formatNumber(row.sem_segundo_olho)} sem segundo olho
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: 'pago',
            header: 'Total pago',
            numeric: true,
            render: (row) => formatCurrency(row.total_pago),
          },
          {
            key: 'bruto',
            header: 'Retorno do arquivo',
            numeric: true,
            render: (row) => formatPercent(row.retorno_bruto, 2, true),
          },
          {
            key: 'ajustado',
            header: 'Retorno ajustado',
            numeric: true,
            render: (row) => (
              <span className="flex items-center justify-end gap-2">
                {formatPercent(row.retorno_ajustado, 2, true)}
                <StatusSeal status={adjustedSeal} compact />
              </span>
            ),
          },
          {
            key: 'candidatos',
            header: 'Candidatos',
            numeric: true,
            render: (row) =>
              row.candidatos > 0 ? <AlertPill>{formatNumber(row.candidatos)}</AlertPill> : null,
          },
          {
            key: 'fora',
            header: 'Fora do ajuste',
            numeric: true,
            render: (row) =>
              row.fora_do_ajuste > 0 ? (
                <span className="text-overdue">{formatNumber(row.fora_do_ajuste)}</span>
              ) : null,
          },
        ]}
      />

      <aside
        aria-label="Definição das métricas"
        className="rounded-md border border-hairline px-4 py-3 text-caption text-ink-mute"
      >
        <p className="mb-2">
          Métricas do motor, versão <span className="tnum">{overview.versao}</span>.
        </p>
        <dl className="flex flex-col gap-2">
          {overview.metricas.map((metric) => (
            <div key={metric.id}>
              <dt className="font-medium text-ink-secondary">{metric.nome}</dt>
              <dd>{metric.definicao}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}
