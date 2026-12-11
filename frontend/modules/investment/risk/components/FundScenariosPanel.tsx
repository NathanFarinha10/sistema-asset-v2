'use client';

import { useState } from 'react';

import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { getOverview } from '../services/risk.service';

import { ScenariosPane } from './ScenariosPane';

const loadOverview = () => getOverview();

export interface FundScenariosPanelProps {
  /** Cadastrar e encerrar cenários (`gerir_risco`). */
  canWrite: boolean;
}

/**
 * Os cenários de stress (Fundo › Risco › Cenários de stress). O cadastro é um só para a casa:
 * o cenário vale para todos os fundos na próxima avaliação.
 */
export function FundScenariosPanel({ canWrite }: FundScenariosPanelProps) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`overview#${version}`, loadOverview);

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return <LoadingSkeleton variant="table" rows={4} />;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-ink-mute">
        Os cenários são os mesmos para todos os fundos. Depois de cadastrar ou encerrar, avalie o
        fundo em Indicadores para o risco usar a mudança.
      </p>
      <ScenariosPane
        categories={remote.data.categorias}
        canWrite={canWrite}
        version={version}
        onChanged={() => setVersion((v) => v + 1)}
      />
    </div>
  );
}
