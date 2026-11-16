import { cn } from '@/shared/utils/cn';
import { formatNumber } from '@/shared/utils/format';

import type { PriceTotals } from '../schemas/prices.schemas';

interface Figure {
  id: keyof PriceTotals;
  label: string;
  /** Sem preço, antigo e fora do padrão pedem atenção quando passam de zero. */
  attention: boolean;
}

const FIGURES: Figure[] = [
  { id: 'ativos', label: 'Ativos', attention: false },
  { id: 'com_preco', label: 'Com preço', attention: false },
  { id: 'sem_preco', label: 'Sem preço', attention: true },
  { id: 'antigos', label: 'Antigos', attention: true },
  { id: 'fora_do_padrao', label: 'Fora do padrão', attention: true },
  { id: 'manuais', label: 'Manuais', attention: false },
];

export interface PricesTotalsProps {
  totals: PriceTotals;
}

/** A faixa de totais: os números vêm prontos da API, a tela não soma. */
export function PricesTotals({ totals }: PricesTotalsProps) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {FIGURES.map((figure) => {
        const value = totals[figure.id];
        return (
          <div
            key={figure.id}
            className="flex flex-col gap-1 rounded-lg border border-hairline bg-canvas px-4 py-3 shadow-level-1"
          >
            <dt className="micro-cap text-ink-mute">{figure.label}</dt>
            <dd
              className={cn(
                'tnum text-heading-lg',
                figure.attention && value > 0 ? 'text-overdue' : 'text-ink-heading'
              )}
            >
              {formatNumber(value)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
