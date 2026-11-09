'use client';

import { useSearchParams } from 'next/navigation';

import { BarList } from '@/shared/components/ui/BarList';
import { Card } from '@/shared/components/ui/Card';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { getDeskExposure } from '../services/assets.service';

const load = (key: string) => getDeskExposure(new URLSearchParams(key));

/**
 * Exposição por mesa (catálogo: `exposicao_por_mesa`): a carteira própria dos fundos pela mesa
 * de cada posição. É soma de posições, não de PL, e por isso não bate com o AUM.
 */
export function DeskExposureCard({ date }: { date?: string | null }) {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const query = new URLSearchParams();
  const when = date ?? context.referenceDate;
  if (when) query.set('data', when);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  const remote = useRemote(query.toString(), load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const e = remote.data;

  return (
    <Card
      title="Exposição por mesa"
      description={`Posições próprias da carteira mais recente de cada classe (${formatDate(e.janela.de)} a ${formatDate(e.janela.ate)}), pela mesa de cada posição. Soma de posições, não de PL.`}
    >
      <BarList
        label="Exposição por mesa"
        items={e.mesas.map((m) => ({
          key: m.mesa,
          label: m.nome,
          value: formatCurrency(m.valor),
          pct: m.pct,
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
