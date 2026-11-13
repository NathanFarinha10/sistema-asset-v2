'use client';

import { Button } from '@/shared/components/ui/Button';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import { getFund } from '../services/risk.service';

import { ConcentrationSection } from './ConcentrationSection';
import { ExposureSection } from './ExposureSection';
import { FundStressSection } from './FundStressSection';
import { LiquiditySection } from './LiquiditySection';
import { MarketSection } from './MarketSection';
import { NotesSection } from './NotesSection';

/** A chave (`<id>#<versão>`) leva a versão: avaliar de novo muda a versão e recarrega. */
const loadFund = (key: string) => getFund(key.split('#')[0] ?? '');

export interface FundDetailProps {
  fundId: string;
  version: number;
  seal: DataStatus;
  windowDays: number;
  maxGapDays: number;
  minObservations: number;
  /** Sem `onClose`, o botão de fechar não aparece (o detalhe é a própria página). */
  onClose?: () => void;
}

/** O fundo aberto: mercado por classe, concentração, exposição, stress, liquidez e avisos. */
export function FundDetail({
  fundId,
  version,
  seal,
  windowDays,
  maxGapDays,
  minObservations,
  onClose,
}: FundDetailProps) {
  const remote = useRemote(`${fundId}#${version}`, loadFund);
  const fund = useLastReady(remote);

  if (!fund) {
    if (remote?.status === 'error') {
      return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
    }
    return <LoadingSkeleton variant="table" rows={6} />;
  }

  const run = fund.ultima_execucao;
  const result = run?.resultado ?? null;

  return (
    <section
      aria-label={`Detalhe do fundo ${fund.fundo}`}
      className="flex flex-col gap-6 rounded-lg border border-hairline bg-canvas p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-heading-md text-ink-heading">{fund.fundo}</h3>
          <StatusSeal status={seal} />
          {run ? (
            <span className="tnum text-caption text-ink-mute">
              carteira de {formatDate(run.data_da_carteira)}
            </span>
          ) : null}
        </div>
        {onClose ? (
          <Button size="sm" variant="ghost" onClick={onClose}>
            Fechar detalhe
          </Button>
        ) : null}
      </header>

      {remote?.status === 'error' ? (
        <p role="alert" className="text-body-md text-destructive">
          {remote.message}
        </p>
      ) : null}

      {result ? (
        <>
          <MarketSection
            market={result.mercado}
            windowDays={windowDays}
            maxGapDays={maxGapDays}
            minObservations={minObservations}
          />
          <ConcentrationSection concentration={result.concentracao} />
          <ExposureSection exposure={result.exposicao} />
          <FundStressSection stress={result.stress} />
          <LiquiditySection fundId={fund.fundo_id} liquidity={fund.liquidez} />
          <NotesSection warnings={result.avisos} portfolios={result.carteiras} />
        </>
      ) : (
        <>
          <p className="text-body-md text-ink-mute">
            Este fundo ainda não foi avaliado. Use Avaliar agora para gravar a primeira execução.
          </p>
          <LiquiditySection fundId={fund.fundo_id} liquidity={fund.liquidez} />
        </>
      )}
    </section>
  );
}
