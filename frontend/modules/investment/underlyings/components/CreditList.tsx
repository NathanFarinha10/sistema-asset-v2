'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { FiguresBand, type Figure } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { TimeSeriesChart } from '@/shared/components/ui/TimeSeriesChart';
import { entityHref } from '@/shared/config/navigation';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatMillions, formatNumber } from '@/shared/utils/format';

import { getCreditSeries, getLatestAssessment, listCredits } from '../services/credit.service';
import {
  attentionOf,
  filterCredits,
  formatPoints,
  formatScore,
  vehiclesOf,
} from '../utils/creditView';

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
  const unconfirmed = lastros.filter((row) => !row.confirmada_no_arquivo_mais_recente).length;
  const withoutCollateral = lastros.filter((row) => row.valor_garantia === null).length;

  const figures: Figure[] = [
    {
      label: 'Saldo devedor',
      value: formatMillions(totais.saldo_devedor),
      context: `${formatNumber(totais.ccis)} CCIs · ${formatCurrency(totais.saldo_devedor)}`,
    },
    {
      label: 'Provisão (PDD)',
      value: indicators ? formatMillions(indicators.provisao) : '—',
      context: indicators
        ? `${formatPoints(indicators.provisao_percentual)} do saldo · arrasto ${formatCurrency(summary?.provisao.efeito_do_arrasto)}`
        : 'Sem execução do motor',
      status: indicators ? 'managerial' : undefined,
    },
    {
      label: 'LTV da carteira',
      value: indicators ? formatPoints(indicators.ltv_da_carteira) : '—',
      context: indicators
        ? `${formatPoints(indicators.ltv_das_com_garantia)} só das ${formatNumber(totais.com_garantia)} com garantia`
        : undefined,
    },
    {
      label: 'Saldo acima de 90 dias',
      value: indicators ? formatPoints(indicators.saldo_acima_de_90_dias_pct) : '—',
      context: indicators
        ? `${formatPoints(indicators.saldo_com_atraso_pct)} com algum atraso`
        : undefined,
    },
  ];
  const secondFigures: Figure[] = [
    {
      label: 'Valor vencido',
      value: formatMillions(totais.valor_inadimplente),
      context: `${formatNumber(totais.com_valor_vencido)} CCIs · ${formatPoints(indicators?.valor_inadimplente_pct)} do saldo`,
    },
    {
      label: 'Elegíveis',
      value: indicators ? formatNumber(indicators.elegiveis) : '—',
      context: indicators ? formatCurrency(indicators.valor_elegivel) : undefined,
    },
    {
      label: 'Concentração (5 maiores)',
      value: summary ? formatPoints(summary.concentracao_5_maiores_pct) : '—',
      context: 'Devedores, não CCIs',
    },
    {
      label: 'Em execução 9.514',
      value: formatNumber(totais.em_execucao),
      context: 'CCIs em alguma etapa',
    },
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
      {execucao ? (
        <p className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
          Rating e provisão da execução do motor de {formatDate(execucao.data_referencia)}, com a
          metodologia {execucao.metodologia}.
          {summary?.data_base_divergente
            ? ' As CCIs têm data-base de meses diferentes.'
            : summary?.data_base
              ? ` Data-base ${formatDate(summary.data_base)}.`
              : ''}
        </p>
      ) : (
        <p className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
          O motor de crédito ainda não rodou: rating e provisão aparecem depois da primeira
          execução.
        </p>
      )}
      <FiguresBand figures={figures} />
      <FiguresBand figures={secondFigures} />

      {unconfirmed > 0 || withoutCollateral > 0 || (summary?.ratings_preliminares ?? 0) > 0 ? (
        <div className="flex flex-col gap-2 rounded-lg border border-hairline bg-canvas p-4">
          <h3 className="text-heading-md text-ink-heading">A olhar</h3>
          <ul className="flex flex-col gap-1 text-body-md text-ink-secondary">
            {unconfirmed > 0 ? (
              <li>
                <span className="tnum font-medium text-ink">{formatNumber(unconfirmed)}</span> CCIs
                não vieram no arquivo mais recente da servicer e estão sem confirmar.{' '}
                <Link
                  href="/atividades/filas?area=monitoramento"
                  className="text-primary underline-offset-2 hover:underline"
                >
                  Ver pendências
                </Link>
              </li>
            ) : null}
            {withoutCollateral > 0 ? (
              <li>
                <span className="tnum font-medium text-ink">{formatNumber(withoutCollateral)}</span>{' '}
                CCIs sem valor de garantia: o LTV delas não se calcula.
              </li>
            ) : null}
            {summary && summary.ratings_preliminares > 0 ? (
              <li>
                <span className="tnum font-medium text-ink">
                  {formatNumber(summary.ratings_preliminares)}
                </span>{' '}
                ratings são preliminares: a cobertura da nota está abaixo do mínimo da metodologia
                (hoje só o LTV e os dias de atraso têm nota).
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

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
              render: (row) => (
                <span className="flex flex-col">
                  <span>{row.codigos.servicer ?? row.codigos.cetip ?? row.nome}</span>
                  <span className="text-caption text-ink-mute">{row.devedor ?? '—'}</span>
                </span>
              ),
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
              render: (row) => (
                <span className="inline-flex items-center gap-2">
                  {row.campos_corrigidos.includes('balance') ? (
                    <StatusSeal status="manual" compact />
                  ) : null}
                  {formatCurrency(row.saldo_devedor)}
                </span>
              ),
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
                  <span className="inline-flex items-center gap-2">
                    <span className="tnum font-medium">{row.avaliacao.rating.publicado}</span>
                    {row.avaliacao.rating.preliminar ? <Pill tone="gold">preliminar</Pill> : null}
                  </span>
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
              header: 'Provisão',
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
              header: 'Execução 9.514',
              render: (row) => (row.execucao.etapa ? row.execucao.etapa_rotulo : null),
            },
            {
              key: 'estado',
              header: 'Dado',
              render: (row) => (
                <span className="inline-flex items-center gap-1">
                  {!row.confirmada_no_arquivo_mais_recente ? (
                    <StatusSeal status="break" compact />
                  ) : null}
                  {attentionOf(row).length > 0 && row.confirmada_no_arquivo_mais_recente ? (
                    <span className="text-caption text-ink-mute">
                      {formatNumber(attentionOf(row).length)} aviso(s)
                    </span>
                  ) : null}
                </span>
              ),
            },
          ]}
        />
        <p className="tnum text-body-md text-ink-secondary">
          {formatNumber(rows.length)} de {formatNumber(lastros.length)} CCIs. O saldo é o da
          data-base de cada CCI; o rating e a provisão vêm da execução do motor.
        </p>
      </div>
      {uploadPanel}
    </div>
  );
}
