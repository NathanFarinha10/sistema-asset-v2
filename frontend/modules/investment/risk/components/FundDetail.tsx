import type { FundDetailData } from '../schemas/risk.schemas';

import { ConcentrationSection } from './ConcentrationSection';
import { ExposureSection } from './ExposureSection';
import { LiquiditySection } from './LiquiditySection';
import { MarketSection } from './MarketSection';
import { PortfoliosSection } from './PortfoliosSection';

export interface FundDetailProps {
  fund: FundDetailData;
}

/** O fundo aberto: mercado por subclasse, concentração, exposição, liquidez e carteiras lidas. */
export function FundDetail({ fund }: FundDetailProps) {
  const result = fund.ultima_execucao?.resultado ?? null;

  return (
    <section
      aria-label={`Detalhe do fundo ${fund.fundo}`}
      className="flex flex-col gap-6 rounded-lg border border-hairline bg-canvas p-5"
    >
      <h3 className="text-heading-md text-ink-heading">{fund.fundo}</h3>

      {result ? (
        <>
          <MarketSection market={result.mercado} />
          <ConcentrationSection concentration={result.concentracao} />
          <ExposureSection exposure={result.exposicao} />
        </>
      ) : null}
      <LiquiditySection fundId={fund.fundo_id} liquidity={fund.liquidez} />
      {result ? <PortfoliosSection portfolios={result.carteiras} /> : null}
    </section>
  );
}
