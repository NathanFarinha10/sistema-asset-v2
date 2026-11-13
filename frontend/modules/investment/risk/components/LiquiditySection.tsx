import Link from 'next/link';

import { formatCurrency } from '@/shared/utils/format';

import type { LiquiditySnapshot } from '../schemas/risk.schemas';
import { formatPct, LIQUIDITY_ROUTE, liquidityChip } from '../utils/risk';

import { Item } from './Item';
import { ToneBadge } from './ToneBadge';

export interface LiquiditySectionProps {
  fundId: string;
  liquidity: LiquiditySnapshot | null | undefined;
}

/** Resumo da liquidez gravada; a curva e a cobertura moram na página de Liquidez. */
export function LiquiditySection({ fundId, liquidity }: LiquiditySectionProps) {
  const chip = liquidityChip(liquidity);
  return (
    <section aria-label="Liquidez" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-heading-md text-ink-heading">Liquidez</h4>
        <ToneBadge tone={chip.tone}>{chip.label}</ToneBadge>
      </div>
      {liquidity ? (
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Item term="Caixa de hoje">{formatCurrency(liquidity.caixa_de_hoje)}</Item>
          <Item term="D+30">{formatPct(liquidity.d30_pct_pl)} do PL</Item>
          <Item term="Ilíquido">{formatPct(liquidity.iliquido_pct_ativos)} dos ativos</Item>
          <Item term="Cobertura">{chip.label}</Item>
          <Item term="Sob pressão">{liquidity.sob_pressao ? 'sim' : 'não'}</Item>
        </dl>
      ) : (
        <p className="text-body-md text-ink-mute">Sem avaliação de liquidez para este fundo.</p>
      )}
      <p className="text-body-md">
        <Link
          href={`${LIQUIDITY_ROUTE}?fundo=${encodeURIComponent(fundId)}`}
          className="text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Ver a curva de liquidez do fundo
        </Link>
      </p>
    </section>
  );
}
