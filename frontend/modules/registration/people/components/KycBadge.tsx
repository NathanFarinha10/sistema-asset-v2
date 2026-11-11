import { Pill } from '@/shared/components/ui/Pill';

import { KYC_LABELS, label } from '../utils/personLabels';

/**
 * A situação do KYC em pílula. Vencido e reprovado pedem atenção e usam terracota (`overdue`):
 * não é erro, por isso não é vermelho.
 */
export function KycBadge({ state }: { state: string }) {
  if (state === 'vencido' || state === 'reprovado') {
    return (
      <span className="inline-flex items-center rounded-full bg-overdue-subdued px-2 py-0.5 text-caption whitespace-nowrap text-overdue">
        {label(KYC_LABELS, state)}
      </span>
    );
  }
  if (state === 'aprovado') {
    return (
      <span className="inline-flex items-center rounded-full bg-success-subdued px-2 py-0.5 text-caption whitespace-nowrap text-success">
        {label(KYC_LABELS, state)}
      </span>
    );
  }
  return <Pill tone="neutral">{label(KYC_LABELS, state)}</Pill>;
}
