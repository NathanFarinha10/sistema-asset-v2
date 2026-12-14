'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PartialDataBanner,
} from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatPercent } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type {
  EventCandidate,
  EventsOverview,
  OutsideAdjustment,
  QuotaEvent,
} from '../schemas/events.schemas';
import { getClassDetail } from '../services/events.service';
import {
  APPROVALS_ROUTE,
  SITUATIONS,
  SITUATION_LABELS,
  TYPE_FILTERS,
  TYPE_FILTER_LABELS,
  candidateInitial,
  classKey,
  classLabel,
  eventTypeName,
  factorLabel,
  filterEvents,
  formatPrecise,
  metricSeal,
  parseClassKey,
  type NewEventInitial,
  type Situation,
  type TypeFilter,
} from '../utils/events';

import { AnnulModal } from './AnnulModal';
import { EventsTable } from './EventsTable';
import { QuotaChart } from './QuotaChart';
import { SeriesTable } from './SeriesTable';

/** A chave (`class:<id>#n`) leva a versão: escrever muda a versão e recarrega. */
const loadDetail = (key: string) => getClassDetail(parseClassKey(key));

type SeriesView = 'chart' | 'table';

export interface ClassDetailProps {
  classId: string;
  version: number;
  overview: EventsOverview;
  canWrite: boolean;
  type: TypeFilter;
  situation: Situation;
  /** Endereço da lista de classes ("← Todas as classes"); sem ele, não há volta. */
  backHref?: string;
  /** Dentro da página do fundo: sem o link de volta nem o título da classe. */
  embedded?: boolean;
  go: (change: Record<string, string | null>) => void;
  /** Abre o modal de lançamento já preenchido. */
  onLaunch: (initial: NewEventInitial) => void;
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

function Figure({ label, value, seal }: { label: string; value: string; seal: DataStatus }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-hairline bg-canvas p-5 shadow-level-1">
      <span className="micro-cap text-ink-mute">{label}</span>
      <span className="tnum text-figure-xl text-ink-heading">{value}</span>
      <span>
        <StatusSeal status={seal} />
      </span>
    </div>
  );
}

function CandidateCard({
  candidate,
  canWrite,
  onLaunch,
}: {
  candidate: EventCandidate;
  canWrite: boolean;
  onLaunch: () => void;
}) {
  const suggestion =
    candidate.tipo === 'grupamento'
      ? `Fator ${factorLabel(candidate.fator)}`
      : `Total ${formatCurrency(candidate.valor_total)} · ${formatPrecise(candidate.valor_por_cota)} por cota`;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline bg-canvas px-4 py-3">
      <div className="flex flex-col gap-1">
        <p className="tnum text-body-md text-ink">
          <span className="font-medium">{formatDate(candidate.data)}</span> ·{' '}
          {candidate.tipo === 'grupamento' ? 'Possível grupamento' : 'Possível pagamento'} · cota{' '}
          {formatPercent(candidate.variacao_da_cota, 2, true)}
        </p>
        <p className="text-body-md text-ink-secondary">{candidate.texto}</p>
        <p className="tnum text-caption text-ink-mute">{suggestion}</p>
      </div>
      {canWrite ? (
        <Button
          variant="secondary"
          size="sm"
          aria-label={`Lançar o evento candidato de ${formatDate(candidate.data)}`}
          onClick={onLaunch}
        >
          Lançar este evento
        </Button>
      ) : null}
    </li>
  );
}

/** A classe aberta: retorno com e sem eventos, gráfico das cotas, candidatos e eventos. */
export function ClassDetail({
  classId,
  version,
  overview,
  canWrite,
  type,
  situation,
  backHref,
  embedded = false,
  go,
  onLaunch,
  onChanged,
}: ClassDetailProps) {
  const remote = useRemote(classKey(classId, version), loadDetail);
  const detail = useLastReady(remote);
  const [seriesView, setSeriesView] = useState<SeriesView>('chart');
  const [annulTarget, setAnnulTarget] = useState<QuotaEvent | null>(null);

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
        ← Todas as classes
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
  const adjustedSeal = metricSeal(overview.metricas, 'retorno_ajustado_por_eventos', 'managerial');
  const pending = detail.pedidos_pendentes.length;
  const pendingText =
    pending === 1
      ? '1 pedido de lançamento aguardando aprovação.'
      : `${pending} pedidos de lançamento aguardando aprovação.`;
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
        <Figure
          label="Retorno do arquivo"
          value={formatPercent(detail.retorno_bruto, 2, true)}
          seal="official"
        />
        <Figure
          label="Retorno ajustado"
          value={formatPercent(detail.retorno_ajustado, 2, true)}
          seal={adjustedSeal}
        />
      </div>

      {missingReturn ? (
        <PartialDataBanner>
          O retorno desta classe ainda não pôde ser calculado com a série atual.
        </PartialDataBanner>
      ) : null}
      {detail.livro_desde ? (
        <PartialDataBanner>
          Esta classe tem livro aberto desde{' '}
          <span className="tnum">{formatDate(detail.livro_desde)}</span>. O evento de depois dessa
          data também entra no livro de transações: o pagamento sai do caixa e a cota gerencial o
          reflete. Os anteriores já estão no saldo inicial.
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
            Esta classe ainda não tem cotas importadas dos arquivos do administrador.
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

      {detail.candidatos.length > 0 ? (
        <Section
          title="Candidatos a evento"
          hint="Quedas da cota que a série sugere olhar. Nenhum vira evento sozinho."
        >
          <p
            role="status"
            className="rounded-md bg-overdue-subdued px-4 py-3 text-body-md text-overdue"
          >
            Candidato não é evento: a queda da cota pode ser perda. Confirme no comunicado do fundo
            antes de lançar.
          </p>
          <ul className="flex flex-col gap-2">
            {detail.candidatos.map((candidate) => (
              <CandidateCard
                key={`${candidate.data}|${candidate.tipo}`}
                candidate={candidate}
                canWrite={canWrite}
                onLaunch={() => onLaunch(candidateInitial(classId, candidate))}
              />
            ))}
          </ul>
        </Section>
      ) : null}

      <Section
        title="Eventos"
        hint="Evento é registrado e aprovado. Lançar ou anular abre um pedido: outra pessoa aprova."
      >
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
              ? 'Nenhum evento anulado nesta classe.'
              : 'Nenhum evento vigente nesta classe.'
          }
          onAnnul={setAnnulTarget}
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
