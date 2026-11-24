'use client';

import { useSearchParams } from 'next/navigation';

import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { TimeSeriesChart } from '@/shared/components/ui/TimeSeriesChart';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatMillions, formatNumber, formatPercent } from '@/shared/utils/format';

import { getEquityDashboard } from '../services/equity.service';
import { formatMonth, formatMultiple, monthPoints } from '../utils/equityView';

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

  const carteira = d.participacao_na_carteira;
  const carteiraTotal = carteira.reduce((sum, p) => sum + p.valor, 0);
  const consolidated = d.consolidado;

  return (
    <div className="flex flex-col gap-6">
      <p className="rounded-lg border border-hairline bg-canvas-soft px-4 py-3 text-body-md text-ink-secondary">
        Os aportes e as distribuições são o <strong>capital modelado</strong> pela planilha
        (necessidade de investimento e retorno), não movimentação de caixa, e o NAV é o{' '}
        <strong>valor do projeto inteiro</strong>, não a fatia do fundo. MOIC, DPI e TIR agregada
        medem o modelo contra o modelo até haver extrato real do veículo.
      </p>

      <FiguresBand
        figures={[
          {
            label: 'MOIC (TVPI)',
            value: formatMultiple(d.metricas.moic),
            status: 'estimated',
            context: `DPI ${formatMultiple(d.metricas.dpi)} · RVPI ${formatMultiple(d.metricas.rvpi)}`,
          },
          {
            label: 'TIR agregada',
            value: formatPercent(d.metricas.tir_agregada, 1),
            status: 'estimated',
            context: 'Aportes, distribuições e NAV no fim',
          },
          {
            label: 'Aportado (modelado)',
            value: mi(d.metricas.aportado, 1),
            context: `Distribuído ${mi(d.metricas.distribuido, 1)}`,
          },
          {
            label: 'Empreendimentos',
            value: formatNumber(d.projetos),
            context: `${formatNumber(d.entregues)} entregues`,
          },
        ]}
      />

      <Card
        title="Dois números para a mesma posição"
        description="A carteira e o Equity medem coisas diferentes. Nada os reconcilia hoje: cada um mostra a sua origem."
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-lg border border-hairline p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="micro-cap text-ink-mute">Na carteira do administrador</span>
              <StatusSeal status="official" />
            </div>
            <span className="tnum text-figure-xl text-ink-heading">
              {carteira.length > 0 ? formatCurrency(carteiraTotal) : '—'}
            </span>
            <span className="text-body-md text-ink-mute">
              {carteira.length > 0
                ? `${carteira.map((p) => p.nome).join(', ')}, na última carteira de cada classe que a detém. É o que entra no PL e na cota.`
                : 'A carteira não traz o topo da cadeia.'}
            </span>
            {carteira
              .flatMap((p) => p.fundos)
              .map((f) => (
                <span key={`${f.fundo_id}${f.data}`} className="tnum text-caption text-ink-mute">
                  {f.fundo} · {formatMonth(f.data)} · {formatCurrency(f.valor)}
                </span>
              ))}
          </div>
          <div className="flex flex-col gap-2 rounded-lg border border-hairline p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="micro-cap text-ink-mute">NAV do Equity (a 100% dos projetos)</span>
              <StatusSeal status="estimated" />
            </div>
            <span className="tnum text-figure-xl text-ink-heading">
              {formatCurrency(d.metricas.nav)}
            </span>
            <span className="text-body-md text-ink-mute">
              A soma das marcações (laudos de 2023) e, onde não há marcação, do aportado líquido
              mais o resultado projetado. Alimenta o MOIC e a TIR agregada.
            </span>
          </div>
        </div>
      </Card>

      <FiguresBand
        figures={[
          { label: 'VGV total', value: formatMillions(d.vgv_total) },
          {
            label: 'Unidades',
            value: formatNumber(d.unidades_total),
            context: `${formatNumber(d.projetos_com_unidades)} projetos com unidades`,
          },
          {
            label: 'Capital exigido (consolidado)',
            value: mi(consolidated.capital_exigido_apos, 1),
            status: 'estimated',
            context: `Pico em ${formatMonth(consolidated.mes_do_pico_apos)}, com financiamento`,
          },
          {
            label: 'Payback consolidado',
            value: formatMonth(consolidated.payback_apos),
            status: 'estimated',
            context: `TIR ${formatPercent(consolidated.tir_apos, 1)} com financiamento`,
          },
        ]}
      />

      <Card
        title="Caixa consolidado projetado"
        description={`O fluxo dos ${d.projetos} empreendimentos somado mês a mês, com financiamento: o capital exigido é o pior ponto desta curva (${mi(consolidated.capital_exigido_apos, 1)}), e não a soma dos piores meses de cada projeto. Sem financiamento seriam ${mi(consolidated.capital_exigido_antes, 1)}; o financiamento custa ${mi(consolidated.custo_do_financiamento, 1)} de resultado.`}
      >
        <TimeSeriesChart
          points={monthPoints(d.curva_de_exposicao, (p) => p.acumulado)}
          label={`Caixa acumulado projetado de ${formatMonth(consolidated.inicio)} a ${formatMonth(consolidated.fim)}`}
          formatTick={(value, decimals) => mi(value, decimals)}
          formatValue={(value) => formatCurrency(value)}
          valueLabel="Caixa acumulado"
        />
      </Card>

      <Card
        title="Desempenho por safra"
        description="A safra é o ano do primeiro aporte (ou do início da obra). A TIR de safra com pouco capital e NAV cheio não se reporta."
      >
        <DataTable
          caption="Desempenho por safra"
          rows={d.safras}
          getRowKey={(row) => String(row.safra)}
          columns={[
            { key: 'safra', header: 'Safra', numeric: true, render: (row) => row.safra },
            {
              key: 'projetos',
              header: 'Projetos',
              numeric: true,
              render: (row) => formatNumber(row.projetos),
            },
            {
              key: 'aportado',
              header: 'Aportado (modelado)',
              numeric: true,
              render: (row) => formatCurrency(row.aportado),
            },
            {
              key: 'tvpi',
              header: 'TVPI',
              numeric: true,
              render: (row) => formatMultiple(row.tvpi),
            },
            { key: 'dpi', header: 'DPI', numeric: true, render: (row) => formatMultiple(row.dpi) },
            {
              key: 'tir',
              header: 'TIR',
              numeric: true,
              render: (row) => formatPercent(row.tir, 1),
            },
          ]}
        />
      </Card>

      <Card
        title="Track record por projeto"
        description="Os entregues primeiro, depois o maior resultado projetado. Projeto entregue com payback no futuro é projeção, não resultado realizado."
      >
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
