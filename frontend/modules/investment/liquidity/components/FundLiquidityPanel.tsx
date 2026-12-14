'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { TextInput } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import { getOverview, runAssessment } from '../services/liquidity.service';
import { movementsHref, parseSharePct, runSummary } from '../utils/liquidity';

import { FundDetail } from './FundDetail';
import { ProfilesPane } from './ProfilesPane';

const loadOverview = () => getOverview();

type Part = 'liquidez' | 'perfis';

const PART_OPTIONS: { id: Part; label: string }[] = [
  { id: 'liquidez', label: 'Liquidez' },
  { id: 'perfis', label: 'Perfis das cotas' },
];

export interface FundLiquidityPanelProps {
  fundId: string;
  /** A data de referência do contexto da URL (`?data=`), usada ao avaliar. Nulo = hoje. */
  asOf: string | null;
  /** Avaliar, definir a política de caixa e informar perfil (`gerir_liquidez`). */
  canWrite: boolean;
  /** As sub-abas da página: o botão de avaliar fica na mesma linha delas. */
  subTabs: ReactNode;
}

/**
 * A liquidez de um fundo na página dele (Fundo › Risco › Liquidez): a última execução gravada,
 * a política de caixa e o perfil de liquidez das cotas que o fundo detém. A fila de resgates é a
 * captação lançada em Carteira › Movimentações.
 */
export function FundLiquidityPanel({ fundId, asOf, canWrite, subTabs }: FundLiquidityPanelProps) {
  const [version, setVersion] = useState(0);
  const [part, setPart] = useState<Part>('liquidez');
  const [run, setRun] = useState<{ busy: boolean; error: string | null; result: string | null }>({
    busy: false,
    error: null,
    result: null,
  });
  // Quanto do giro diário a venda captura: enquanto a pessoa não digita, vale o padrão da política.
  const [shareText, setShareText] = useState<string | null>(null);
  const remote = useRemote(`overview#${version}`, loadOverview);
  const overview = useLastReady(remote);
  const shareValue = shareText ?? String(overview?.participacao_padrao_pct ?? 20);
  const sharePct = parseSharePct(shareValue);

  const reload = () => setVersion((v) => v + 1);
  const assess = async () => {
    if (sharePct === null) {
      setRun({ busy: false, result: null, error: 'O % do giro vai de 1 a 100.' });
      return;
    }
    setRun({ busy: true, error: null, result: null });
    try {
      const result = await runAssessment(asOf, fundId, sharePct);
      setRun({ busy: false, error: null, result: runSummary(result) });
      reload();
    } catch (error) {
      setRun({
        busy: false,
        result: null,
        error: error instanceof Error ? error.message : 'A avaliação não rodou.',
      });
    }
  };

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {subTabs}
      {canWrite ? (
        <Button variant="primary" disabled={run.busy} onClick={() => void assess()}>
          {run.busy ? 'Avaliando…' : 'Avaliar agora'}
        </Button>
      ) : null}
    </div>
  );

  if (!overview && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!overview) {
    return (
      <div className="flex flex-col gap-4">
        {toolbar}
        <LoadingSkeleton variant="table" rows={6} />
      </div>
    );
  }

  const row = overview.fundos.find((item) => item.fundo_id === fundId);

  return (
    <div className="flex flex-col gap-4">
      {toolbar}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips<Part> label="Mostrar" value={part} onChange={setPart} options={PART_OPTIONS} />
        {canWrite ? (
          <label className="flex items-center gap-2 whitespace-nowrap text-body-md text-ink-secondary">
            % do giro diário
            <span className="w-20">
              <TextInput
                inputMode="decimal"
                className="tnum"
                value={shareValue}
                onChange={(event) => setShareText(event.target.value)}
              />
            </span>
          </label>
        ) : null}
      </div>
      {run.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {run.error}
        </p>
      ) : null}
      {run.result ? (
        <p role="status" className="tnum text-body-md text-success">
          {run.result}
        </p>
      ) : null}

      {part === 'liquidez' ? (
        row?.ultima_execucao ? (
          <FundDetail
            fundId={fundId}
            canWrite={canWrite}
            version={version}
            horizon={overview.horizonte_dias}
            tickDays={overview.degraus}
            onChanged={reload}
          />
        ) : (
          <EmptyState title="Sem avaliação de liquidez">
            Ainda não há avaliação de liquidez deste fundo.
          </EmptyState>
        )
      ) : null}
      {part === 'perfis' ? (
        row ? (
          <ProfilesPane
            fundName={row.fundo}
            canWrite={canWrite}
            version={version}
            onChanged={reload}
          />
        ) : (
          <EmptyState title="Fundo fora da avaliação">
            Este fundo não está na lista de liquidez.
          </EmptyState>
        )
      ) : null}

      <p className="text-caption text-ink-mute">
        <Link
          href={movementsHref(fundId)}
          className="text-primary underline-offset-2 hover:underline"
        >
          Ver as movimentações do fundo
        </Link>
      </p>
    </div>
  );
}
