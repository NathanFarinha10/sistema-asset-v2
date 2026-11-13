import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { formatCurrency, formatNumber } from '@/shared/utils/format';

import type { OverviewSummary } from '../utils/liquidity';

export interface SummaryCardsProps {
  summary: OverviewSummary;
  /** O selo do caixa de hoje, do catálogo de métricas. */
  cashSeal: DataStatus;
}

/** Contagens e somas do resultado gravado: a tela só conta e soma, nunca refaz a avaliação. */
export function SummaryCards({ summary, cashSeal }: SummaryCardsProps) {
  const items: { title: string; value: string; seal?: DataStatus }[] = [
    { title: 'Fundos avaliados', value: formatNumber(summary.evaluated) },
    { title: 'Sob pressão', value: formatNumber(summary.underPressure) },
    { title: 'Cobertura não avaliada', value: formatNumber(summary.notAssessed) },
    { title: 'Resgates previstos', value: formatNumber(summary.plannedRedemptions) },
    { title: 'Caixa de hoje', value: formatCurrency(summary.cashToday), seal: cashSeal },
  ];
  return (
    <section aria-label="Resumo da liquidez" className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {items.map((item) => (
          <div
            key={item.title}
            className="flex flex-col gap-1 rounded-md border border-hairline p-3"
          >
            <span className="micro-cap text-ink-mute">{item.title}</span>
            <span className="flex flex-wrap items-center gap-2">
              <span className="tnum text-heading-lg text-ink-heading">{item.value}</span>
              {item.seal ? <StatusSeal status={item.seal} compact /> : null}
            </span>
          </div>
        ))}
      </div>
      <p className="text-caption text-ink-mute">
        Lido da última avaliação gravada de cada fundo. A cobertura não avaliada é de fundo com
        cadastro incompleto.
      </p>
    </section>
  );
}
