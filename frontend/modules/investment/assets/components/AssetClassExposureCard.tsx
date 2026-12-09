'use client';

import { useSearchParams } from 'next/navigation';

import { BarList } from '@/shared/components/ui/BarList';
import { Card } from '@/shared/components/ui/Card';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatNumber } from '@/shared/utils/format';

import { getAssetClassExposure } from '../services/assets.service';

const load = (key: string) => getAssetClassExposure(new URLSearchParams(key));

/**
 * Exposição por classe de ativo (catálogo: `exposicao_por_classe_ativo`): a carteira própria dos
 * fundos pela classe de ativo de cada posição. É soma de posições, não de PL, e por isso não bate
 * com o AUM.
 */
export function AssetClassExposureCard({
  date,
  fundIds,
}: {
  date?: string | null;
  /** Só os fundos dela (por exemplo, os de uma gestora); sem isso, a casa inteira. */
  fundIds?: string[];
}) {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const query = new URLSearchParams();
  const when = date ?? context.referenceDate;
  if (when) query.set('data', when);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  if (fundIds) query.set('fundos', fundIds.join(','));
  const remote = useRemote(query.toString(), load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const e = remote.data;

  return (
    <Card title="Exposição por classe de ativo (Ativos)">
      <BarList
        label="Exposição por classe de ativo"
        items={e.classes_ativo.map((c) => ({
          key: c.classe_ativo,
          label: c.nome,
          value: formatCurrency(c.valor),
          pct: c.pct,
        }))}
      />
      {e.sem_ativo.linhas > 0 ? (
        <p className="mt-3 text-caption text-ink-mute">
          {formatNumber(e.sem_ativo.linhas)} linha(s) sem ativo no cadastro ficaram fora (
          <span className="tnum">{formatCurrency(e.sem_ativo.valor)}</span>).
        </p>
      ) : null}
    </Card>
  );
}
