'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { TimeSeriesChart } from '@/shared/components/ui/TimeSeriesChart';
import { useRemote } from '@/shared/lib/useRemote';
import {
  formatCurrency,
  formatDate,
  formatMillions,
  formatNumber,
  formatPercent,
} from '@/shared/utils/format';

import type { AssetDetail, EvolutionPoint } from '../schemas/assets.schemas';
import { getAssetEvolution } from '../services/assets.service';
import { newestFirst, totalChange } from '../utils/assetView';

const splitKey = (key: string) => {
  const [id, query = ''] = key.split('?');
  return [id, new URLSearchParams(query)] as const;
};
const loadEvolution = (key: string) => getAssetEvolution(...splitKey(key));

const tick = (value: number, decimals: number) => `${formatNumber(value / 1_000_000, decimals)} mi`;

/** Variação com o sinal na frente: o negativo leva "-", o positivo leva "+". */
const signedCurrency = (value: number | null | undefined) =>
  value !== null && value !== undefined && value > 0
    ? `+${formatCurrency(value)}`
    : formatCurrency(value);

function Summary({ points }: { points: EvolutionPoint[] }) {
  const last = points[points.length - 1];
  const since = points[0]?.data;
  const total = totalChange(points);
  const change = last?.variacao ?? null;
  return (
    <FactList
      items={[
        ['PU médio', last?.pu_medio != null ? formatNumber(last.pu_medio, 8) : null],
        [
          'Variação no último mês',
          change ? (
            <span key="m" className="tnum">
              {signedCurrency(change.valor)}
              {change.pct !== null ? ` (${formatPercent(change.pct, 2, true)})` : ''}
            </span>
          ) : null,
        ],
        [
          'Por quantidade e por preço',
          change?.efeito_quantidade != null && change.efeito_preco != null ? (
            <span key="e" className="tnum">
              {signedCurrency(change.efeito_quantidade)} pela quantidade ·{' '}
              {signedCurrency(change.efeito_preco)} pelo preço
            </span>
          ) : null,
        ],
        [
          'Desde a primeira posição',
          total ? (
            <span key="t" className="tnum">
              {signedCurrency(total.value)}
              {total.pct !== null ? ` (${formatPercent(total.pct, 2, true)})` : ''}
            </span>
          ) : null,
        ],
        ['Primeira posição na série', since ? formatDate(since) : null],
      ]}
    />
  );
}

function Evolution({ points }: { points: EvolutionPoint[] }) {
  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Resumo da posição">
        <Summary points={points} />
      </PanelSection>
      <PanelSection title="Posição mês a mês">
        <TimeSeriesChart
          label="Valor da posição do ativo, mês a mês"
          area
          points={points.map((point) => ({
            data: point.data,
            value: point.valor,
            extra: point.pu_medio ?? undefined,
          }))}
          valueLabel="Posição"
          extraLabel="PU médio"
          formatExtra={(value) => formatNumber(value, 8)}
          formatTick={tick}
          formatValue={formatMillions}
        />
      </PanelSection>
      <PanelSection title="Variação por quantidade e por preço">
        <DataTable<EvolutionPoint>
          caption="Evolução da posição do ativo, do mês mais recente para o mais antigo"
          rows={newestFirst(points)}
          getRowKey={(row) => row.data}
          maxHeight="none"
          columns={[
            { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => formatCurrency(row.valor),
            },
            {
              key: 'quantidade',
              header: 'Quantidade',
              numeric: true,
              render: (row) => formatNumber(row.quantidade, 2),
            },
            {
              key: 'pu',
              header: 'PU médio',
              numeric: true,
              render: (row) => formatNumber(row.pu_medio, 8),
            },
            {
              key: 'variacao',
              header: 'Variação',
              numeric: true,
              render: (row) => (row.variacao ? signedCurrency(row.variacao.valor) : '—'),
            },
            {
              key: 'pct',
              header: '%',
              numeric: true,
              render: (row) =>
                row.variacao?.pct != null ? formatPercent(row.variacao.pct, 2, true) : '—',
            },
            {
              key: 'quantity-effect',
              header: 'Efeito da quantidade',
              numeric: true,
              render: (row) =>
                row.variacao?.efeito_quantidade != null
                  ? signedCurrency(row.variacao.efeito_quantidade)
                  : '—',
            },
            {
              key: 'price-effect',
              header: 'Efeito do preço',
              numeric: true,
              render: (row) =>
                row.variacao?.efeito_preco != null
                  ? signedCurrency(row.variacao.efeito_preco)
                  : '—',
            },
          ]}
        />
        <p className="text-caption text-ink-mute">
          O efeito da quantidade é a mudança de quantidade ao PU médio do mês anterior; o efeito do
          preço é a mudança do PU médio sobre a quantidade de agora. Os dois somam a variação. Sem
          quantidade em alguma posição, só o valor é mostrado.
        </p>
      </PanelSection>
    </div>
  );
}

/**
 * Panorama do ativo: a evolução da posição (valor, PU médio e a variação dividida em quantidade e
 * preço, vindas do motor `positionEvolution`). Os documentos têm a própria aba.
 */
export function AssetPanorama({ asset, query }: { asset: AssetDetail; query: string }) {
  const remote = useRemote(`${asset.id}?${query}`, loadEvolution);
  return (
    <div className="flex flex-col gap-8">
      {remote?.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {remote?.status === 'ready' ? (
        remote.data.pontos.length === 0 ? (
          <EmptyState title="Sem posição na série">
            Nenhuma carteira até a data traz este ativo.
          </EmptyState>
        ) : (
          <Evolution points={remote.data.pontos} />
        )
      ) : null}
    </div>
  );
}
