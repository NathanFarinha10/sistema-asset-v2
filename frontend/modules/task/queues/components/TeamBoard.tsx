'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Card } from '@/shared/components/ui/Card';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatNumber } from '@/shared/utils/format';

import type { QueueSummary } from '../schemas/queue.schemas';
import { getTeamBoardData, type TeamBoardData } from '../services/queue.service';
import {
  BANDS,
  groupByPerson,
  summarizeAreas,
  widthPercent,
  type DeadlineBand,
  type PersonLoad,
} from '../utils/teamBoard';

const REFRESH_MS = 60_000;

const BAND_COLORS: Record<DeadlineBand, string> = {
  atrasado: 'bg-overdue',
  hoje: 'bg-gold',
  proximos_dias: 'bg-primary-soft',
  depois: 'bg-primary-subdued',
  sem_prazo: 'bg-hairline-input',
};

const load = () => getTeamBoardData();

const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  });

const days = (value: number | null) => (value === null ? '—' : `${formatNumber(value, 1)} d`);

/**
 * Filas por área numa tabela de colunas nomeadas: na fila, com alguém, atrasados e espera média
 * (com a máxima embaixo). Sob o nome da área, uma barra fina compara o tamanho das filas. O
 * atrasado é número em terracota, e não uma segunda barra; zero atrasado fica "—", para o olho
 * achar só o que pede atenção.
 */
function AreasTable({ areas, scale }: { areas: QueueSummary[]; scale: number }) {
  return (
    <table className="w-full text-body-md">
      <caption className="sr-only">
        Filas por área: itens na fila, com alguém, atrasados e espera
      </caption>
      <thead>
        <tr className="border-b border-hairline text-caption text-ink-mute">
          <th scope="col" className="py-1 text-left font-normal">
            Área
          </th>
          <th scope="col" className="py-1 pl-3 text-right font-normal">
            Na fila
          </th>
          <th scope="col" className="py-1 pl-3 text-right font-normal">
            Com alguém
          </th>
          <th scope="col" className="py-1 pl-3 text-right font-normal">
            Atrasados
          </th>
          <th scope="col" className="py-1 pl-3 text-right font-normal">
            Espera média
          </th>
        </tr>
      </thead>
      <tbody>
        {areas.map((area) => (
          <tr key={area.area} className="border-b border-hairline/60 align-top">
            <th scope="row" className="py-2 text-left font-normal">
              <Link
                href={`/atividades/filas?area=${area.area}`}
                className="text-ink hover:underline focus-visible:outline-2 focus-visible:outline-primary"
              >
                {area.nome}
              </Link>
              <span
                role="img"
                aria-label={`${area.nome}: ${area.na_fila} na fila e ${area.com_alguem} com alguém`}
                className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-canvas-soft"
              >
                <span
                  className="h-full bg-primary"
                  style={{ width: `${widthPercent(area.na_fila, scale)}%` }}
                />
                <span
                  className="h-full bg-primary-soft"
                  style={{ width: `${widthPercent(area.com_alguem, scale)}%` }}
                />
              </span>
            </th>
            <td className="tnum py-2 pl-3 text-right">{formatNumber(area.na_fila)}</td>
            <td className="tnum py-2 pl-3 text-right">{formatNumber(area.com_alguem)}</td>
            <td
              className={cn(
                'tnum py-2 pl-3 text-right',
                area.atrasados > 0 ? 'text-overdue' : 'text-ink-mute'
              )}
            >
              {area.atrasados > 0 ? formatNumber(area.atrasados) : '—'}
            </td>
            <td className="tnum py-2 pl-3 text-right">
              {days(area.espera_media_dias)}
              <span className="block text-caption text-ink-mute">
                máx. {days(area.espera_max_dias)}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function BandLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-mute">
      {BANDS.map((band) => (
        <li key={band.id} className="flex items-center gap-1.5">
          <span aria-hidden className={cn('size-2.5 rounded-full', BAND_COLORS[band.id])} />
          {band.label}
        </li>
      ))}
    </ul>
  );
}

function PersonRow({ person, scale }: { person: PersonLoad; scale: number }) {
  const summary = BANDS.filter((b) => person.bands[b.id] > 0)
    .map((b) => `${person.bands[b.id]} ${b.label.toLowerCase()}`)
    .join(', ');
  return (
    <li className="flex flex-col gap-1 py-2 md:grid md:grid-cols-[12rem_1fr_9rem] md:items-center md:gap-4">
      <span className="truncate text-body-md text-ink">{person.name}</span>
      <span
        role="img"
        aria-label={`${person.name}: ${summary}`}
        className="flex h-3 overflow-hidden rounded-full bg-canvas-soft"
        style={{ width: `${Math.max(widthPercent(person.total, scale), 4)}%` }}
      >
        {BANDS.map((band) =>
          person.bands[band.id] > 0 ? (
            <span
              key={band.id}
              className={cn('h-full', BAND_COLORS[band.id])}
              style={{ width: `${widthPercent(person.bands[band.id], person.total)}%` }}
            />
          ) : null
        )}
      </span>
      <span className="tnum text-caption text-ink-secondary md:text-right">
        {formatNumber(person.total)} {person.total === 1 ? 'item' : 'itens'}
        {person.overdue > 0 ? (
          <span className="text-overdue"> · {formatNumber(person.overdue)} atrasados</span>
        ) : null}
      </span>
    </li>
  );
}

function Board({ data, shownAt }: { data: TeamBoardData; shownAt: number }) {
  const areas = data.areas.filter((a) => a.na_fila + a.com_alguem > 0);
  const totals = summarizeAreas(data.areas);
  const people = groupByPerson(data.items.itens);
  const areaScale = Math.max(0, ...areas.map((a) => a.na_fila + a.com_alguem));
  const personScale = Math.max(0, ...people.map((p) => p.total));
  const truncated = data.items.itens.length >= data.items.limite;

  return (
    <section className="flex flex-col gap-6" aria-label="Painel da equipe">
      <div className="flex flex-col gap-3">
        <FiguresBand
          figures={[
            { label: 'Abertos', value: formatNumber(totals.open), context: 'em todas as áreas' },
            { label: 'Na fila', value: formatNumber(totals.queued), context: 'esperam alguém' },
            {
              label: 'Com alguém',
              value: formatNumber(totals.withSomeone),
              context: 'já têm responsável',
            },
            {
              label: 'Atrasados',
              value: formatNumber(totals.overdue),
              context: `maior espera ${days(totals.maxWaitDays)}`,
            },
          ]}
        />
        <p className="tnum text-caption text-ink-mute" role="status">
          Atualizado às {clock(shownAt)} · recarrega a cada minuto
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card
          title="Filas por área"
          description="Itens abertos de cada área; a barra compara o tamanho das filas."
          actions={
            <Link className="text-body-md text-primary underline" href="/atividades/filas">
              Abrir as filas
            </Link>
          }
        >
          {areas.length === 0 ? (
            <p className="text-body-md text-ink-mute">Nenhuma fila com item aberto.</p>
          ) : (
            <>
              <ul
                className="mb-3 flex gap-4 text-caption text-ink-mute"
                aria-label="Legenda da barra"
              >
                <li className="flex items-center gap-1.5">
                  <span aria-hidden className="size-2.5 rounded-full bg-primary" />
                  Na fila
                </li>
                <li className="flex items-center gap-1.5">
                  <span aria-hidden className="size-2.5 rounded-full bg-primary-soft" />
                  Com alguém
                </li>
              </ul>
              <AreasTable areas={areas} scale={areaScale} />
            </>
          )}
        </Card>

        <Card
          title="Carga por pessoa"
          description={
            truncated
              ? `Primeiros ${formatNumber(data.items.limite)} itens abertos.`
              : 'Itens abertos de cada pessoa, pelo prazo.'
          }
        >
          {people.length === 0 ? (
            <p className="text-body-md text-ink-mute">Nenhum item aberto.</p>
          ) : (
            <>
              <div className="mb-2">
                <BandLegend />
              </div>
              <ul className="flex flex-col divide-y divide-hairline">
                {people.map((person) => (
                  <PersonRow key={person.key} person={person} scale={personScale} />
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>
    </section>
  );
}

/**
 * Dashboard Geral › Operações: como está o trabalho da equipe. Filas por área e carga por
 * pessoa, recarregadas sozinhas a cada minuto. Enquanto recarrega, segue mostrando o último
 * quadro, sem piscar.
 */
export function TeamBoard() {
  const [tick, setTick] = useState(0);
  const [shown, setShown] = useState<TeamBoardData | null>(null);
  const remote = useRemote(String(tick), load);

  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  if (remote?.status === 'ready' && remote.data !== shown) setShown(remote.data);

  if (remote?.status === 'error' && !shown)
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  if (!shown) return <LoadingSkeleton variant="figures" />;
  return <Board data={shown} shownAt={shown.loadedAt} />;
}
