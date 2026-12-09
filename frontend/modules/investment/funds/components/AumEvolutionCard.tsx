'use client';

import { useSearchParams } from 'next/navigation';

import { Card } from '@/shared/components/ui/Card';
import { StackedAreaChart } from '@/shared/components/ui/StackedAreaChart';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { TimeSeriesChart } from '@/shared/components/ui/TimeSeriesChart';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatMillions, formatNumber } from '@/shared/utils/format';

import type { AumEvolution } from '../schemas/house.schemas';
import { getHouseEvolution } from '../services/funds.service';
import { managerChart, totalPoints } from '../utils/evolutionView';

const load = (key: string) => getHouseEvolution(new URLSearchParams(key));

const tick = (value: number, decimals: number) => `${formatNumber(value / 1_000_000, decimals)} mi`;

/** A chave do pedido da evolução: a data e o "como sabíamos em" da URL, e a gestora, se houver. */
export function useAumEvolution(manager?: string | null) {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  if (manager && /^(\d{14}|nao_informada)$/.test(manager)) query.set('gestora', manager);
  return useRemote(query.toString(), load);
}

/**
 * A evolução do AUM bruto mês a mês, em área. Com `byManager`, empilhada por gestora (a soma é o
 * AUM); sem ele, uma série só, a do total da casa ou da gestora filtrada. Os pontos vêm prontos
 * do motor; aqui só se desenha.
 */
export function AumEvolutionCard({
  evolution,
  byManager = false,
  title = 'Evolução do AUM',
}: {
  evolution: AumEvolution | null;
  byManager?: boolean;
  title?: string;
}) {
  const points = evolution ? totalPoints(evolution) : [];
  const stacked = evolution && byManager ? managerChart(evolution) : null;
  return (
    <Card title={title} description="Fim de cada mês; o último ponto é a data escolhida.">
      {points.length === 0 ? (
        <p className="text-body-md text-ink-mute">Sem carteira para montar a série.</p>
      ) : stacked ? (
        <StackedAreaChart
          label="AUM bruto por gestora, mês a mês"
          monthly
          showTotal
          totalLabel="AUM"
          series={stacked.series}
          points={stacked.points}
          formatTick={tick}
          formatValue={formatMillions}
        />
      ) : (
        <TimeSeriesChart
          label="AUM bruto, mês a mês"
          area
          points={points}
          valueLabel="AUM"
          formatTick={tick}
          formatValue={formatMillions}
        />
      )}
    </Card>
  );
}

/** O cartão com o próprio carregamento (o Dashboard e a página da gestora). */
export function AumEvolutionSection({
  manager,
  byManager,
}: {
  manager?: string | null;
  byManager?: boolean;
}) {
  const remote = useAumEvolution(manager);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={4} />;
  if (remote.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  return <AumEvolutionCard evolution={remote.data} byManager={byManager} />;
}
