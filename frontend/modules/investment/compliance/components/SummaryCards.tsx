import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { formatNumber } from '@/shared/utils/format';

import type { OverviewSummary } from '../utils/compliance';

export interface SummaryCardsProps {
  summary: OverviewSummary;
  seal: DataStatus;
}

/** Contagens do resultado gravado: a tela só conta linhas, nunca refaz a regra. */
export function SummaryCards({ summary, seal }: SummaryCardsProps) {
  const items: [string, number][] = [
    ['Bases avaliadas', summary.evaluated],
    ['Com regra fora do limite', summary.outOfLimit],
    ['Rompimentos abertos', summary.openBreaches],
    ['Bloqueantes', summary.blocking],
    ['Com exceção', summary.withException],
  ];
  return (
    <section aria-label="Resumo do enquadramento" className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {items.map(([title, value]) => (
          <div key={title} className="flex flex-col gap-1 rounded-md border border-hairline p-3">
            <span className="micro-cap text-ink-mute">{title}</span>
            <span className="tnum text-heading-lg text-ink-heading">{formatNumber(value)}</span>
          </div>
        ))}
      </div>
      <p className="flex items-center gap-2 text-caption text-ink-mute">
        <StatusSeal status={seal} />
        Lido da última avaliação gravada de cada base.
      </p>
    </section>
  );
}
