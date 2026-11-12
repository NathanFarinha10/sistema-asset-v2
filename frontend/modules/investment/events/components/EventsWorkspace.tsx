'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import { getOverview } from '../services/events.service';
import {
  emptyInitial,
  hrefWith,
  parseSituation,
  parseTypeFilter,
  type NewEventInitial,
} from '../utils/events';

import { ClassDetail } from './ClassDetail';
import { ClassesView } from './ClassesView';
import { NewEventModal } from './NewEventModal';

/** A chave (`overview#n`) leva a versão: escrever muda a versão e recarrega. */
const loadOverview = () => getOverview();

export interface EventsWorkspaceProps {
  /** Lançar evento e anular evento: ambos abrem um pedido de aprovação. */
  canWrite: boolean;
}

/**
 * Operação › Backoffice › Eventos (fase A: eventos de cota). Evento é registrado e aprovado,
 * nunca inferido da queda da cota: a série só sugere candidatos.
 */
export function EventsWorkspace({ canWrite }: EventsWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const classId = params.get('classe') ?? '';
  const type = parseTypeFilter(params.get('tipo'));
  const situation = parseSituation(params.get('situacao'));
  const [version, setVersion] = useState(0);
  const [launch, setLaunch] = useState<NewEventInitial | null>(null);

  const remote = useRemote(`overview#${version}`, loadOverview);
  const overview = useLastReady(remote);

  const search = params.toString();
  const go = (change: Record<string, string | null>) =>
    router.replace(hrefWith(pathname, search, change), { scroll: false });
  const reload = () => setVersion((v) => v + 1);

  return (
    <section className="flex flex-col gap-4" aria-label="Eventos de cota">
      {canWrite && overview ? (
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => setLaunch(emptyInitial(classId))}>
            Lançar evento
          </Button>
        </div>
      ) : null}

      {!overview && remote?.status === 'loading' ? (
        <LoadingSkeleton variant="table" rows={8} />
      ) : null}
      {!overview && remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {overview && !classId ? (
        <ClassesView
          overview={overview}
          onOpen={(id) => go({ classe: id, tipo: null, situacao: null })}
        />
      ) : null}
      {overview && classId ? (
        <ClassDetail
          key={classId}
          classId={classId}
          version={version}
          overview={overview}
          canWrite={canWrite}
          type={type}
          situation={situation}
          backHref={hrefWith(pathname, search, { classe: null, tipo: null, situacao: null })}
          go={go}
          onLaunch={setLaunch}
          onChanged={reload}
        />
      ) : null}

      {overview && launch ? (
        <NewEventModal
          classes={overview.classes}
          types={overview.tipos}
          initial={launch}
          onClose={() => setLaunch(null)}
          onDone={reload}
        />
      ) : null}
    </section>
  );
}
