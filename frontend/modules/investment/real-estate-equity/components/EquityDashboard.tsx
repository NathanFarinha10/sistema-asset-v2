'use client';

import { useSearchParams } from 'next/navigation';

import { Card } from '@/shared/components/ui/Card';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { TimeSeriesChart } from '@/shared/components/ui/TimeSeriesChart';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatMillions, formatNumber } from '@/shared/utils/format';

import { getEquityDashboard } from '../services/equity.service';
import { formatMonth, monthPoints } from '../utils/equityView';

import { TrackRecordTable } from './TrackRecordTable';

const load = (key: string) => getEquityDashboard(new URLSearchParams(key));

/** O contexto da URL (a data de referência) como a query da API. */
export function useEquityQuery(): string {
  const params = useSearchParams();
  const { referenceDate } = parseUrlContext(params);
  const query = new URLSearchParams();
  if (referenceDate) query.set('data', referenceDate);
  return query.toString();
}

const mi = (value: number, digits: number) => `${formatNumber(value / 1_000_000, digits)} mi`;

/**
 * Operação › Monitoramento › Real Estate Equity: o dashboard do Equity (pacote real-estate-equity). A
 * tela lê o que a API calculou. ATENÇÃO ao que os números são: o capital é MODELADO pela planilha
 * (não caixa) e o NAV é a 100% do projeto (não a fatia do fundo); a carteira conta outro número.
 */
export function EquityDashboard() {
  const remote = useRemote(useEquityQuery(), load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="figures" rows={2} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const d = remote.data;

  if (d.projetos === 0) {
    return (
      <EmptyState title="Nenhum empreendimento com dado no Equity">
        Os dados entram pela importação da planilha de fluxos
        (`investment:load-legacy-equity-data`).
      </EmptyState>
    );
  }

  const consolidated = d.consolidado;

  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          { label: 'VGV total', value: formatMillions(d.vgv_total) },
          { label: 'Unidades', value: formatNumber(d.unidades_total) },
          {
            label: 'Capital exigido (consolidado)',
            value: mi(consolidated.capital_exigido_apos, 1),
          },
          { label: 'Payback consolidado', value: formatMonth(consolidated.payback_apos) },
        ]}
      />
      <Card title="Caixa consolidado projetado">
        <TimeSeriesChart
          points={monthPoints(d.curva_de_exposicao, (p) => p.acumulado)}
          label={`Caixa acumulado projetado de ${formatMonth(consolidated.inicio)} a ${formatMonth(consolidated.fim)}`}
          formatTick={(value, decimals) => mi(value, decimals)}
          formatValue={(value) => formatCurrency(value)}
          valueLabel="Caixa acumulado"
        />
      </Card>

      <Card title="Track record por projeto">
        <TrackRecordTable rows={d.track_record} />
      </Card>

      {d.sem_fluxo.length > 0 ? (
        <p role="status" className="text-body-md text-ink-mute">
          Sem fluxo importado: {d.sem_fluxo.join(', ')}. Os números deles ficam vazios.
        </p>
      ) : null}
    </div>
  );
}
