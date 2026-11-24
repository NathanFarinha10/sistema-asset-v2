'use client';

import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { getEquityDashboard } from '../services/equity.service';

import { useEquityQuery } from './EquityDashboard';
import { TrackRecordTable } from './TrackRecordTable';

const load = (key: string) => getEquityDashboard(new URLSearchParams(key));

/**
 * Operação › Monitoramento › Real Estate Equity › Empreendimentos: um empreendimento por linha, com o filtro por
 * fase. O nome abre a página do empreendimento. Os números são do fluxo da planilha, a 100% do
 * projeto.
 */
export function EquityProjects() {
  const remote = useRemote(useEquityQuery(), load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={5} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  if (remote.data.track_record.length === 0) {
    return (
      <EmptyState title="Nenhum empreendimento com dado no Equity">
        Os dados entram pela importação da planilha de fluxos.
      </EmptyState>
    );
  }
  return <TrackRecordTable rows={remote.data.track_record} />;
}
