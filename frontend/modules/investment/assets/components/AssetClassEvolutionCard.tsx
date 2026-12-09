'use client';

import { useSearchParams } from 'next/navigation';

import { Card } from '@/shared/components/ui/Card';
import { StackedAreaChart } from '@/shared/components/ui/StackedAreaChart';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatMillions, formatNumber } from '@/shared/utils/format';

import { getAssetClassEvolution } from '../services/assets.service';
import { classEvolutionChart } from '../utils/classEvolutionChart';

const load = (key: string) => getAssetClassEvolution(new URLSearchParams(key));

const tick = (value: number, decimals: number) => `${formatNumber(value / 1_000_000, decimals)} mi`;

/**
 * Exposição por classe de ativo ao longo do tempo (catálogo: `exposicao_por_classe_ativo`), mês a
 * mês, a mesma conta do cartão do dia. É soma de posições, não de PL: não bate com o AUM. Com
 * `fundIds`, só dos fundos pedidos (os de uma gestora).
 */
export function AssetClassEvolutionCard({ fundIds }: { fundIds?: string[] }) {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  if (fundIds) query.set('fundos', fundIds.join(','));
  const remote = useRemote(query.toString(), load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={4} />;
  if (remote.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  const chart = classEvolutionChart(remote.data);

  return (
    <Card title="Exposição por classe de ativo ao longo do tempo">
      <StackedAreaChart
        label="Exposição por classe de ativo, mês a mês"
        monthly
        series={chart.series}
        points={chart.points}
        formatTick={tick}
        formatValue={formatMillions}
      />
    </Card>
  );
}
