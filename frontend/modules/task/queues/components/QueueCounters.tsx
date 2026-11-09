'use client';

import Link from 'next/link';

import { Card } from '@/shared/components/ui/Card';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatNumber } from '@/shared/utils/format';

import { getSummary } from '../services/queue.service';

const load = () => getSummary();

/**
 * Os contadores das filas por área, para o Dashboard Geral: quantos itens esperam alguém, quantos
 * estão com alguém e quantos estão atrasados. Abre a fila.
 */
export function QueueCounters() {
  const remote = useRemote('resumo', load);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const areas = remote.data.filter((a) => a.na_fila + a.com_alguem > 0);

  return (
    <Card
      title="Filas por área"
      description="Atividades e pendências abertas. A esteira, a ingestão e o cadastro abrem itens aqui."
      actions={
        <Link className="text-body-md text-primary underline" href="/atividades/filas">
          Abrir as filas
        </Link>
      }
    >
      {areas.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhuma fila com item aberto.</p>
      ) : (
        <ul className="flex flex-col gap-2 text-body-md">
          {areas.map((a) => (
            <li key={a.area} className="flex flex-wrap justify-between gap-2">
              <Link className="text-ink hover:underline" href={`/atividades/filas?area=${a.area}`}>
                {a.nome}
              </Link>
              <span className="tnum text-ink-secondary">
                {formatNumber(a.na_fila)} na fila · {formatNumber(a.com_alguem)} com alguém
                {a.atrasados > 0 ? (
                  <span className="text-overdue"> · {formatNumber(a.atrasados)} atrasados</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
