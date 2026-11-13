import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { formatNumber } from '@/shared/utils/format';

import { formatPct, signedCurrency, signedPct, type OverviewSummary } from '../utils/risk';

export interface SummaryCardsProps {
  summary: OverviewSummary;
  /** O selo dos números de risco, do catálogo de métricas. */
  seal: DataStatus;
}

interface Card {
  title: string;
  value: string;
  detail?: string;
  seal?: DataStatus;
}

/** Escolhe e conta o resultado gravado: a tela nunca refaz a conta (ADR 0008). */
export function SummaryCards({ summary, seal }: SummaryCardsProps) {
  const { maxVar, maxIssuer, worst } = summary;
  const items: Card[] = [
    { title: 'Fundos avaliados', value: formatNumber(summary.evaluated) },
    {
      title: 'Maior VaR 95% de 1 dia',
      value: maxVar ? formatPct(maxVar.value, 2) : '—',
      detail: maxVar ? `${maxVar.fund} › ${maxVar.className}` : 'sem fundo avaliado',
      seal,
    },
    {
      title: 'Maior concentração',
      value: maxIssuer ? formatPct(maxIssuer.value) : '—',
      detail: maxIssuer ? `${maxIssuer.fund}, maior emissor % do PL` : 'sem fundo avaliado',
      seal,
    },
    { title: 'Cenários vigentes', value: formatNumber(summary.scenarios) },
    {
      title: 'Pior resultado da casa',
      value: worst ? signedCurrency(worst.result) : 'sem cenário cadastrado',
      detail: worst ? `${worst.name}, ${signedPct(worst.pct)} do PL` : undefined,
      seal: worst ? seal : undefined,
    },
  ];
  return (
    <section aria-label="Resumo do risco" className="flex flex-col gap-2">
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
            {item.detail ? (
              <span className="tnum text-caption text-ink-mute">{item.detail}</span>
            ) : null}
          </div>
        ))}
      </div>
      <p className="text-caption text-ink-mute">Lido da última avaliação gravada de cada fundo.</p>
    </section>
  );
}
