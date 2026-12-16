'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PartialDataBanner,
} from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatPercent } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { OutsideAdjustment, QuotaEvent } from '../schemas/events.schemas';
import { getClassDetail } from '../services/events.service';
import {
  APPROVALS_ROUTE,
  SITUATIONS,
  SITUATION_LABELS,
  TYPE_FILTERS,
  TYPE_FILTER_LABELS,
  classKey,
  classLabel,
  eventTypeName,
  filterEvents,
  parseClassKey,
  type Situation,
  type TypeFilter,
} from '../utils/events';

import { AnnulModal } from './AnnulModal';
import { EditEventModal } from './EditEventModal';
import { EventsTable } from './EventsTable';
import { QuotaChart } from './QuotaChart';
import { SeriesTable } from './SeriesTable';

/** A chave (`class:<id>#n`) leva a versão: escrever muda a versão e recarrega. */
const loadDetail = (key: string) => getClassDetail(parseClassKey(key));

type SeriesView = 'chart' | 'table';

export interface ClassDetailProps {
  classId: string;
  version: number;
  canWrite: boolean;
  type: TypeFilter;
  situation: Situation;
  /** Endereço da lista de subclasses ("← Todas as subclasses"); sem ele, não há volta. */
  backHref?: string;
  /** Dentro da página do fundo: sem o link de volta nem o título da subclasse. */
  embedded?: boolean;
  go: (change: Record<string, string | null>) => void;
  /** Um pedido foi enviado: a visão recarrega. */
  onChanged: () => void;
}

interface SectionProps {
  title: string;
  hint?: string;
  children: ReactNode;
}

function Section({ title, hint, children }: SectionProps) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div>
        <h3 className="text-heading-md text-ink-heading">{title}</h3>
        {hint ? <p className="text-caption text-ink-mute">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-hairline bg-canvas p-5 shadow-level-1">
      <span className="micro-cap text-ink-mute">{label}</span>
      <span className="tnum text-figure-xl text-ink-heading">{value}</span>
    </div>
  );
}

/** A subclasse aberta: retorno com e sem eventos, gráfico das cotas e eventos. */
export function ClassDetail({
  classId,
  version,
  canWrite,
  type,
  situation,
  backHref,
  embedded = false,
  go,
  onChanged,
}: ClassDetailProps) {
  const remote = useRemote(classKey(classId, version), loadDetail);
  const detail = useLastReady(remote);
  const [seriesView, setSeriesView] = useState<SeriesView>('chart');
  const [annulTarget, setAnnulTarget] = useState<QuotaEvent | null>(null);
  const [editTarget, setEditTarget] = useState<QuotaEvent | null>(null);

  const eventDates = useMemo(
    () => (detail ? detail.aplicados.map((applied) => applied.data_na_serie) : []),
    [detail]
  );

  const back =
    embedded || !backHref ? null : (
      <Link
        href={backHref}
        className="text-body-md text-primary underline-offset-2 hover:underline"
      >
        ← Todas as subclasses
      </Link>
    );

  if (!detail && remote?.status === 'error') {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      </div>
    );
  }
  if (!detail) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <LoadingSkeleton variant="page" rows={6} />
      </div>
    );
  }

  const events = filterEvents(detail.eventos, type, situation);
  const pending = detail.pedidos_pendentes.length;
  const pendingText =
    pending === 1
      ? '1 pedido de evento aguardando aprovação.'
      : `${pending} pedidos de evento aguardando aprovação.`;
  const missingReturn = detail.retorno_bruto === null || detail.retorno_ajustado === null;

  return (
    <div className="flex flex-col gap-6">
      {embedded ? null : (
        <div className="flex flex-col gap-2">
          {back}
          <h2 className="text-heading-lg text-ink-heading">
            {classLabel(detail.fundo, detail.classe)}
          </h2>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Figure label="Retorno do arquivo" value={formatPercent(detail.retorno_bruto, 2, true)} />
        <Figure label="Retorno ajustado" value={formatPercent(detail.retorno_ajustado, 2, true)} />
      </div>

      {missingReturn ? (
        <PartialDataBanner>
          O retorno desta subclasse ainda não pôde ser calculado com a série atual.
        </PartialDataBanner>
      ) : null}
      {pending > 0 ? (
        <PartialDataBanner>
          <span className="tnum">{pendingText}</span>{' '}
          <Link href={APPROVALS_ROUTE} className="text-primary underline-offset-2 hover:underline">
            Abrir Aprovações
          </Link>
        </PartialDataBanner>
      ) : null}

      <Section title="Cota do arquivo e cota ajustada">
        {detail.serie.length === 0 ? (
          <EmptyState title="Sem série de cotas">
            Esta subclasse ainda não tem cotas importadas dos arquivos do administrador.
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-4 shadow-level-1">
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSeriesView(seriesView === 'chart' ? 'table' : 'chart')}
              >
                {seriesView === 'chart' ? 'Ver como tabela' : 'Ver como gráfico'}
              </Button>
            </div>
            {seriesView === 'chart' ? (
              <QuotaChart series={detail.serie} eventDates={eventDates} />
            ) : (
              <SeriesTable series={detail.serie} />
            )}
          </div>
        )}
      </Section>

      <Section title="Eventos">
        <div className="flex flex-wrap gap-4">
          <FilterChips<TypeFilter>
            label="Tipo de evento"
            value={type}
            onChange={(next) => go({ tipo: next === 'todos' ? null : next })}
            options={TYPE_FILTERS.map((id) => ({
              id,
              label: TYPE_FILTER_LABELS[id],
              count: filterEvents(detail.eventos, id, situation).length,
            }))}
          />
          <FilterChips<Situation>
            label="Situação do evento"
            value={situation}
            onChange={(next) => go({ situacao: next === 'vigentes' ? null : next })}
            options={SITUATIONS.map((id) => ({
              id,
              label: SITUATION_LABELS[id],
              count: filterEvents(detail.eventos, type, id).length,
            }))}
          />
        </div>
        <EventsTable
          events={events}
          canWrite={canWrite}
          emptyMessage={
            situation === 'anulados'
              ? 'Nenhum evento anulado nesta subclasse.'
              : 'Nenhum evento ativo nesta subclasse.'
          }
          onEdit={setEditTarget}
          onDelete={setAnnulTarget}
        />
      </Section>

      {detail.fora_do_ajuste.length > 0 ? (
        <Section
          title="Fora do ajuste"
          hint="Eventos registrados que não entraram na cota ajustada."
        >
          <DataTable<OutsideAdjustment>
            caption="Eventos registrados que ficaram fora da cota ajustada"
            rows={detail.fora_do_ajuste}
            getRowKey={(row) => `${row.data}|${row.tipo}|${row.motivo}`}
            maxHeight={320}
            columns={[
              {
                key: 'data',
                header: 'Data',
                numeric: true,
                render: (row) => formatDate(row.data),
              },
              { key: 'tipo', header: 'Tipo', render: (row) => eventTypeName(row.tipo) },
              { key: 'motivo', header: 'Motivo', render: (row) => row.motivo },
            ]}
          />
        </Section>
      ) : null}

      {editTarget ? (
        <EditEventModal
          key={editTarget.id}
          event={editTarget}
          onClose={() => setEditTarget(null)}
          onDone={onChanged}
        />
      ) : null}
      {annulTarget ? (
        <AnnulModal
          key={annulTarget.id}
          event={annulTarget}
          onClose={() => setAnnulTarget(null)}
          onDone={onChanged}
        />
      ) : null}
    </div>
  );
}
