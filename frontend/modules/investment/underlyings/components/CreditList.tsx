'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { FiguresBand, type Figure } from '@/shared/components/ui/FiguresBand';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { TimeSeriesChart } from '@/shared/components/ui/TimeSeriesChart';
import { entityHref } from '@/shared/config/navigation';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatMillions, formatNumber } from '@/shared/utils/format';

import { getCreditSeries, getLatestAssessment, listCredits } from '../services/credit.service';
import { filterCredits, formatPoints, formatScore, vehiclesOf } from '../utils/creditView';

import { CreditCashPanel } from './CreditCashPanel';
import { CreditUpload } from './CreditUpload';

const loadList = () => listCredits(new URLSearchParams());
const loadLatest = () => getLatestAssessment();
const loadSeries = () => getCreditSeries(new URLSearchParams());

const ALL = '__todos__';

/**
 * Operação › Ativos › Lastros: as CCIs que os fundos carregam. Os fatos vêm da servicer (por
 * data-base), e o rating e a provisão, da última execução do motor de crédito: a tela lê o resultado
 * e não refaz a conta (ADR 0008). A linha abre a página do lastro.
 */
export function CreditList({ canSend = false }: { canSend?: boolean }) {
  const router = useRouter();
  // Gravar um arquivo muda os números: a chave nova recarrega tudo.
  const [refresh, setRefresh] = useState(0);
  const [uploading, setUploading] = useState(false);
  const list = useRemote(`lista:${refresh}`, loadList);
  const latest = useRemote(`ultima:${refresh}`, loadLatest);
  const series = useRemote(`serie:${refresh}`, loadSeries);
  const [search, setSearch] = useState('');
  const [vehicle, setVehicle] = useState<string>(ALL);

  const uploadPanel = uploading ? (
    <CreditUpload
      onClose={() => setUploading(false)}
      onSent={() => setRefresh((value) => value + 1)}
    />
  ) : null;

  if (list?.status === 'loading') return <LoadingSkeleton variant="figures" rows={2} />;
  if (list?.status === 'error') return <ErrorState code={list.code}>{list.message}</ErrorState>;
  if (list?.status !== 'ready') return null;

  const { lastros, totais, execucao } = list.data;
  if (lastros.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <EmptyState title="Nenhum lastro de crédito">
          As CCIs entram pela carga do sistema anterior e pelo arquivo mensal da servicer.
        </EmptyState>
        {canSend ? (
          <div>
            <Button variant="primary" onClick={() => setUploading(true)}>
              Enviar arquivo
            </Button>
          </div>
        ) : null}
        {uploadPanel}
      </div>
    );
  }

  const summary = latest?.status === 'ready' ? latest.data.resumo : null;
  const indicators = summary?.indicadores ?? null;
  const rows = filterCredits(lastros, { search, vehicle: vehicle === ALL ? null : vehicle });
  const vehicles = vehiclesOf(lastros);

  const figures: Figure[] = [
    { label: 'Saldo devedor', value: formatMillions(totais.saldo_devedor) },
    {
      label: 'Provisão (PDD)',
      value: indicators ? formatMillions(indicators.provisao) : '—',
      context: indicators ? undefined : 'Sem execução do motor',
    },
    {
      label: 'LTV da carteira',
      value: indicators ? formatPoints(indicators.ltv_da_carteira) : '—',
    },
    {
      label: 'Saldo acima de 90 dias',
      value: indicators ? formatPoints(indicators.saldo_acima_de_90_dias_pct) : '—',
    },
  ];
  const secondFigures: Figure[] = [
    { label: 'Valor vencido', value: formatMillions(totais.valor_inadimplente) },
    { label: 'Elegíveis', value: indicators ? formatNumber(indicators.elegiveis) : '—' },
    {
      label: 'Concentração (5 maiores)',
      value: summary ? formatPoints(summary.concentracao_5_maiores_pct) : '—',
    },
    { label: 'Em execução', value: formatNumber(totais.em_execucao) },
  ];

  const seriesPoints =
    series?.status === 'ready'
      ? series.data.carteira.map((point) => ({
          data: point.data_base,
          value: point.acima_de_90_dias_pct,
        }))
      : [];

  return (
    <div className="flex flex-col gap-6">
      {canSend ? (
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => setUploading(true)}>
            Enviar arquivo
          </Button>
        </div>
      ) : null}
      {execucao ? null : (
        <p className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
          O motor de crédito ainda não rodou: rating e provisão aparecem depois da primeira
          execução.
        </p>
      )}
      <FiguresBand figures={figures} />
      <FiguresBand figures={secondFigures} />

      {seriesPoints.length >= 2 ? (
        <section
          aria-label="Saldo acima de 90 dias, mês a mês"
          className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-6 shadow-level-1"
        >
          <h3 className="text-heading-md text-ink-heading">Saldo acima de 90 dias, mês a mês</h3>
          <TimeSeriesChart
            points={seriesPoints}
            label="Percentual do saldo com mais de 90 dias de atraso, por data-base"
            formatTick={(value, decimals) => `${formatNumber(value, decimals)}%`}
            formatValue={(value) => formatPoints(value)}
            valueLabel="Acima de 90 dias"
          />
        </section>
      ) : null}

      <CreditCashPanel refresh={refresh} />

      <div className="flex flex-col gap-4">
        <SearchBox
          initial=""
          onSubmit={setSearch}
          hint="Nome, código da servicer, CETIP ou devedor"
          placeholder="Ex.: CCI-HB-503176"
        />
        {vehicles.length > 1 ? (
          <FilterChips<string>
            label="Veículo"
            value={vehicle}
            onChange={setVehicle}
            options={[
              { id: ALL, label: 'Todos os veículos', count: lastros.length },
              ...vehicles.map((v) => ({ id: v.name, label: v.name, count: v.count })),
            ]}
          />
        ) : null}
        <DataTable
          caption="Lastros de crédito (CCIs)"
          rows={rows}
          getRowKey={(row) => row.id}
          onRowClick={(row) => router.push(entityHref({ entityType: 'lastro', id: row.id }))}
          emptyMessage="Nenhuma CCI com esta busca."
          maxHeight={640}
          columns={[
            {
              key: 'cci',
              header: 'CCI',
              render: (row) => row.codigos.servicer ?? row.codigos.cetip ?? row.nome,
            },
            {
              key: 'devedor',
              header: 'Devedor',
              render: (row) => row.devedor ?? '—',
            },
            {
              key: 'veiculo',
              header: 'Veículo',
              render: (row) => row.veiculo?.nome ?? '—',
            },
            {
              key: 'saldo',
              header: 'Saldo devedor',
              numeric: true,
              total: formatCurrency(totais.saldo_devedor),
              render: (row) => formatCurrency(row.saldo_devedor),
            },
            {
              key: 'ltv',
              header: 'LTV',
              numeric: true,
              render: (row) => formatPoints(row.avaliacao?.ltv),
            },
            {
              key: 'atraso',
              header: 'Atraso',
              numeric: true,
              render: (row) =>
                row.dias_atraso === null ? null : (
                  <span className={row.dias_atraso > 0 ? 'text-overdue' : undefined}>
                    {formatNumber(row.dias_atraso)} d
                  </span>
                ),
            },
            {
              key: 'rating',
              header: 'Rating',
              render: (row) =>
                row.avaliacao?.rating.publicado ? (
                  <span className="tnum font-medium">{row.avaliacao.rating.publicado}</span>
                ) : null,
            },
            {
              key: 'nota',
              header: 'Nota',
              numeric: true,
              render: (row) => formatScore(row.avaliacao?.rating.nota),
            },
            {
              key: 'provisao',
              header: 'PDD',
              numeric: true,
              total: indicators ? formatCurrency(indicators.provisao) : undefined,
              render: (row) =>
                row.avaliacao ? (
                  <span className="flex flex-col items-end">
                    <span>{formatCurrency(row.avaliacao.provisao.valor)}</span>
                    <span className="text-caption text-ink-mute">
                      {formatPoints(row.avaliacao.provisao.percentual)}
                      {row.avaliacao.provisao.arrastada ? ' · arrasto' : ''}
                    </span>
                  </span>
                ) : null,
            },
            {
              key: 'execucao',
              header: 'Execução',
              render: (row) => (row.execucao.etapa ? row.execucao.etapa_rotulo : null),
            },
          ]}
        />
        <p className="tnum text-body-md text-ink-secondary">
          {formatNumber(rows.length)} de {formatNumber(lastros.length)} CCIs.
        </p>
      </div>
      {uploadPanel}
    </div>
  );
}
