'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { Card } from '@/shared/components/ui/Card';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { entityHref } from '@/shared/config/navigation';
import { parseUrlContext, todayIso } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import {
  DEFAULT_HORIZON,
  HORIZON_DAYS,
  type AssetEvent,
  type FundEvent,
  type HorizonDays,
} from '../schemas/upcoming.schemas';
import { getUpcoming } from '../services/closing.service';
import { daysLabel, daysUntil, groupByDate } from '../utils/upcomingView';

const load = (key: string) => {
  const [date, days] = key.split('|');
  return getUpcoming(date || null, Number(days));
};

function DateColumn({ date, from }: { date: string; from: string }) {
  const days = daysUntil(from, date);
  return (
    <div className="flex w-24 shrink-0 flex-col">
      <span className="tnum text-heading-md text-ink-heading">{formatDate(date)}</span>
      <span className={cn('tnum text-caption', days < 0 ? 'text-overdue' : 'text-ink-mute')}>
        {daysLabel(days)}
      </span>
    </div>
  );
}

interface TimelineProps<T> {
  items: T[];
  from: string;
  getKey: (item: T) => string;
  render: (item: T) => ReactNode;
}

function Timeline<T extends { data: string }>({ items, from, getKey, render }: TimelineProps<T>) {
  return (
    <ol className="flex flex-col gap-4">
      {groupByDate(items).map((group) => (
        <li
          key={group.date}
          className="flex gap-4 border-t border-hairline pt-3 first:border-t-0 first:pt-0"
        >
          <DateColumn date={group.date} from={from} />
          <ul className="flex min-w-0 flex-1 flex-col gap-3">
            {group.items.map((item) => (
              <li key={getKey(item)} className="flex min-w-0 flex-col gap-1 text-body-md">
                {render(item)}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function FundEventRow({ event }: { event: FundEvent }) {
  return (
    <>
      <span className="flex flex-wrap items-center gap-2">
        {event.atrasado ? (
          <span className="inline-flex items-center rounded-full bg-overdue-subdued px-2 py-0.5 text-caption whitespace-nowrap text-overdue">
            Atrasado
          </span>
        ) : null}
        <Pill>{event.categoria_nome}</Pill>
        <span className="text-ink">{event.titulo}</span>
      </span>
      <Link
        className="text-caption text-primary hover:underline"
        href={entityHref({ entityType: 'fundo', id: event.fundo_id })}
      >
        {event.fundo}
        {event.classe ? ` · ${event.classe}` : ''}
      </Link>
    </>
  );
}

function AssetEventRow({ event }: { event: AssetEvent }) {
  return (
    <>
      <span className="flex flex-wrap items-center gap-2">
        <Pill>{event.tipo_nome}</Pill>
        {event.instrumento_id ? (
          <Link
            className="text-primary hover:underline"
            href={entityHref({ entityType: 'ativo', id: event.instrumento_id })}
          >
            {event.ativo}
          </Link>
        ) : (
          <span className="text-ink">{event.ativo}</span>
        )}
      </span>
      {event.valor_na_carteira !== null ? (
        <span className="tnum text-caption text-ink-secondary">
          {formatCurrency(event.valor_na_carteira)} na carteira
        </span>
      ) : null}
      {event.valor_por_unidade !== null ? (
        <span className="tnum text-caption text-ink-secondary">
          {formatCurrency(event.valor_por_unidade)} por unidade
        </span>
      ) : null}
      {event.fundos.length > 0 ? (
        <span className="text-caption text-ink-mute">{event.fundos.join(', ')}</span>
      ) : null}
    </>
  );
}

function EmptyLine({ until }: { until: string }) {
  return (
    <p className="tnum text-body-md text-ink-mute">
      Nenhum evento agendado até {formatDate(until)}.
    </p>
  );
}

/**
 * Dashboard Geral › Operações: o que vem aí. À esquerda os eventos dos fundos (assembleias,
 * datas da agenda); à direita os dos ativos (vencimentos, pagamentos). A data vem da URL.
 */
export function UpcomingEvents() {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const [days, setDays] = useState<HorizonDays>(DEFAULT_HORIZON);
  const remote = useRemote(`${context.referenceDate ?? ''}|${days}`, load);
  const from = context.referenceDate ?? todayIso();

  return (
    <section className="flex flex-col gap-4" aria-label="Eventos próximos">
      <FilterChips
        label="Horizonte dos eventos"
        options={HORIZON_DAYS.map((d) => ({ id: String(d), label: `${d} dias` }))}
        value={String(days)}
        onChange={(id) => setDays(Number(id) as HorizonDays)}
      />
      {!remote || remote.status === 'loading' ? (
        <LoadingSkeleton variant="table" rows={4} />
      ) : remote.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            title="Eventos Próximos Fundos"
            description={`${formatNumber(remote.data.fundos.length)} até ${formatDate(remote.data.ate)}`}
            actions={
              <Link className="text-body-md text-primary underline" href="/atividades/agenda">
                Abrir a agenda
              </Link>
            }
          >
            {remote.data.fundos.length === 0 ? (
              <EmptyLine until={remote.data.ate} />
            ) : (
              <Timeline
                items={remote.data.fundos}
                from={remote.data.de || from}
                getKey={(e) => e.id}
                render={(e) => <FundEventRow event={e} />}
              />
            )}
          </Card>
          <Card
            title="Eventos Próximos Ativos"
            description={`${formatNumber(remote.data.ativos.length)} até ${formatDate(remote.data.ate)}`}
          >
            {remote.data.ativos.length === 0 ? (
              <EmptyLine until={remote.data.ate} />
            ) : (
              <Timeline
                items={remote.data.ativos}
                from={remote.data.de || from}
                getKey={(e) => e.chave}
                render={(e) => <AssetEventRow event={e} />}
              />
            )}
          </Card>
        </div>
      )}
    </section>
  );
}
