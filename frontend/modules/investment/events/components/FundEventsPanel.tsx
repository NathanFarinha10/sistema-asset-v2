'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { PanelSection } from '@/shared/components/ui/FactList';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import { getOverview } from '../services/events.service';
import {
  emptyInitial,
  parseSituation,
  parseTypeFilter,
  type NewEventInitial,
  type Situation,
  type TypeFilter,
} from '../utils/events';

import { ClassDetail } from './ClassDetail';
import { NewEventModal } from './NewEventModal';

/** A chave (`overview#n`) leva a versão: escrever muda a versão e recarrega. */
const loadOverview = () => getOverview();

export interface FundEventsPanelProps {
  /** A classe da página do fundo: os eventos são da classe, como a cota. */
  classId: string;
  /** Lançar evento e anular evento: ambos abrem um pedido de aprovação (`lancar_evento`). */
  canWrite: boolean;
}

/**
 * Rendimentos e amortizações da classe (Fundo › Carteira › Movimentações): o que o fundo pagou
 * aos cotistas. O evento é registrado e aprovado por outra pessoa, nunca deduzido da queda da
 * cota, e depois de aprovado corrige a cota ajustada e o retorno da classe (Performance, Risco e
 * a evolução do fundo leem a mesma cota ajustada). A série só sugere candidatos.
 */
export function FundEventsPanel({ classId, canWrite }: FundEventsPanelProps) {
  const [version, setVersion] = useState(0);
  const [launch, setLaunch] = useState<NewEventInitial | null>(null);
  const [filters, setFilters] = useState<{ type: TypeFilter; situation: Situation }>({
    type: 'todos',
    situation: 'vigentes',
  });
  const remote = useRemote(`overview#${version}`, loadOverview);
  const overview = useLastReady(remote);

  const go = (change: Record<string, string | null>) =>
    setFilters((current) => ({
      type: 'tipo' in change ? parseTypeFilter(change.tipo) : current.type,
      situation: 'situacao' in change ? parseSituation(change.situacao) : current.situation,
    }));
  const reload = () => setVersion((v) => v + 1);

  return (
    <PanelSection title="Rendimentos e amortizações">
      {canWrite && overview ? (
        <div className="flex justify-end">
          <Button variant="secondary" onClick={() => setLaunch(emptyInitial(classId))}>
            Lançar evento
          </Button>
        </div>
      ) : null}

      {!overview && remote?.status === 'loading' ? (
        <LoadingSkeleton variant="table" rows={4} />
      ) : null}
      {!overview && remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {overview ? (
        <ClassDetail
          key={classId}
          embedded
          classId={classId}
          version={version}
          overview={overview}
          canWrite={canWrite}
          type={filters.type}
          situation={filters.situation}
          go={go}
          onLaunch={setLaunch}
          onChanged={reload}
        />
      ) : null}

      {overview && launch ? (
        <NewEventModal
          classes={overview.classes.filter((c) => c.classe_id === classId)}
          types={overview.tipos}
          initial={launch}
          onClose={() => setLaunch(null)}
          onDone={reload}
        />
      ) : null}
    </PanelSection>
  );
}
