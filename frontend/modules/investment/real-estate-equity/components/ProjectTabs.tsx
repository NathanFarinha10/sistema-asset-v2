'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList } from '@/shared/components/ui/FactList';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState } from '@/shared/components/ui/States';
import { TimeSeriesChart } from '@/shared/components/ui/TimeSeriesChart';
import { parseUrlContext, todayIso } from '@/shared/lib/urlContext';
import {
  formatCurrency,
  formatDate,
  formatMillions,
  formatNumber,
  formatPercent,
} from '@/shared/utils/format';

import type { EquityProject, Scenario } from '../schemas/equity.schemas';
import {
  formatMonth,
  formatPoints,
  formatStake,
  MILESTONE_LABELS,
  monthPoints,
  phaseLabel,
  SCENARIO_LABELS,
  scenarioOf,
} from '../utils/equityView';

import { BookExposureChart } from './BookExposureChart';
import { BookProjectFlows } from './BookProjectFlows';
import { BookWorkProgress } from './BookWorkProgress';
import { ProjectFlowSheet } from './ProjectFlowSheet';

/** O empreendimento se lê com o financiamento à produção, como a casa o contrata. */
const SCENARIO: Scenario = 'apos';

/* ----------------------------------------------- Panorama ----------------------------------------------- */

export function ProjectOverview({ project }: { project: EquityProject }) {
  const params = useSearchParams();
  const referenceMonth = (parseUrlContext(params).referenceDate ?? todayIso()).slice(0, 7);
  const { metricas, projecao, obra, linha_do_tempo: timeline } = project;

  if (!projecao) {
    return (
      <EmptyState title="Sem fluxo importado">
        Este empreendimento ainda não tem fluxo na planilha: os números projetados ficam vazios, e
        nada é estimado por premissa.
      </EmptyState>
    );
  }
  const s = scenarioOf(projecao.resumo, SCENARIO);
  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          { label: 'Resultado projetado', value: formatMillions(s.result) },
          { label: 'TIR do projeto', value: formatPercent(s.irr, 1) },
          { label: 'Capital exigido', value: formatMillions(s.peak) },
          { label: 'Payback', value: formatMonth(s.breakeven) },
        ]}
      />
      <FiguresBand
        figures={[
          {
            label: 'NAV (100% do projeto)',
            value: formatMillions(metricas.nav),
          },
          {
            label: 'Aportado líquido (modelado)',
            value: formatMillions(metricas.aportado_liquido),
          },
          { label: 'Ainda a aportar', value: formatMillions(metricas.capital_ainda_exigido) },
          { label: 'Obra executada', value: formatPoints(obra.hoje?.pct ?? null) },
        ]}
      />
      <Card title="Caixa acumulado do projeto">
        <BookExposureChart
          points={projecao.pontos.map((p) => ({ mes: p.mes, acumulado: p.acumulado_apos }))}
          peakMonth={s.peakMonth}
          paybackMonth={s.breakeven}
          timelines={[timeline]}
        />
      </Card>
      <Card title="Obra: previsto e realizado">
        <BookWorkProgress
          timelines={[timeline]}
          referenceMonth={referenceMonth}
          fullCostProjects={obra.base === 'construction_cost' ? [project.empreendimento.nome] : []}
        />
      </Card>
      <Card title="Fluxo financeiro do projeto">
        <BookProjectFlows
          items={[
            {
              id: project.empreendimento.id,
              name: project.empreendimento.nome,
              flow: projecao.pontos.map((p) => ({ mes: p.mes, apos: p.apos })),
              result: s.result,
              capital: s.peak,
            },
          ]}
        />
      </Card>
    </div>
  );
}

/* ------------------------------------------- Quadro Societário ------------------------------------------- */

export function ProjectPortfolio({ project }: { project: EquityProject }) {
  const sum = project.socios.reduce((acc, s) => acc + (s.percentual ?? 0), 0);
  const withoutPct = project.socios.filter((s) => s.percentual === null).length;
  return (
    <div className="flex flex-col gap-6">
      <Card title="Quadro Societário">
        <DataTable
          caption="Sócios diretos do empreendimento"
          rows={project.socios}
          getRowKey={(row) => `${row.instrumento_id ?? 'nome'}|${row.nome}`}
          emptyMessage="Sem quadro societário registrado."
          columns={[
            {
              key: 'nome',
              header: 'Sócio',
              render: (row) => (
                <span className="flex flex-col">
                  <span>{row.nome}</span>
                  <span className="text-caption text-ink-mute">
                    {row.instrumento_id ? 'No cadastro' : 'De fora do cadastro'}
                  </span>
                </span>
              ),
            },
            {
              key: 'pct',
              header: 'Participação direta',
              numeric: true,
              render: (row) =>
                row.percentual === null ? (
                  <span className="text-ink-mute">Não informado</span>
                ) : (
                  formatStake(row.percentual)
                ),
            },
          ]}
        />
        <p className="mt-3 text-caption text-ink-mute">
          Soma informada{' '}
          <span className="tnum">{formatStake(Math.round(sum * 10_000) / 10_000)}</span>
          {withoutPct > 0 ? `; ${withoutPct} sócio(s) sem percentual.` : '.'}{' '}
          <Link href="/operacao/real-estate-equity/organograma" className="text-primary underline">
            Ver o organograma
          </Link>
        </p>
      </Card>
    </div>
  );
}

/* ------------------------------------------------ Análise ------------------------------------------------ */

export function ProjectAnalysis({
  project,
  id,
  canAdjust,
  onChanged,
}: {
  project: EquityProject;
  id: string;
  canAdjust: boolean;
  onChanged: () => void;
}) {
  const { obra, projecao, grade } = project;
  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          { label: 'Obra (total)', value: formatMillions(obra.total) },
          {
            label: 'Janela da obra',
            value: `${formatMonth(obra.inicio)} a ${formatMonth(obra.fim)}`,
          },
          { label: 'Pico mensal', value: formatMillions(obra.pico?.valor ?? null) },
          { label: 'Executado (financeiro)', value: formatPoints(obra.hoje?.pct ?? null) },
        ]}
      />

      <Card title="Curva de obra">
        <TimeSeriesChart
          points={monthPoints(obra.pontos, (p) => p.pct)}
          label="Evolução financeira da obra, em % do total"
          formatTick={(value, decimals) => `${formatNumber(value, decimals)}%`}
          formatValue={(value) => `${formatNumber(value, 1)}%`}
          valueLabel="Obra executada"
        />
      </Card>

      <Card title="Marcos">
        <DataTable
          caption="Marcos do empreendimento"
          rows={obra.marcos}
          getRowKey={(row) => `${row.mes}|${row.rotulo}`}
          emptyMessage="A planilha não traz marcos."
          maxHeight={260}
          columns={[
            { key: 'mes', header: 'Mês', numeric: true, render: (row) => formatMonth(row.mes) },
            { key: 'rotulo', header: 'Marco', render: (row) => row.rotulo },
            {
              key: 'tipo',
              header: 'Tipo',
              render: (row) => MILESTONE_LABELS[row.tipo] ?? row.tipo,
            },
          ]}
        />
      </Card>

      {projecao ? (
        <Card title="Projeção de caixa nos dois cenários">
          <DataTable
            caption="Projeção de caixa nos dois cenários"
            rows={(['antes', 'apos'] as Scenario[]).map((id) => ({
              id,
              ...scenarioOf(projecao.resumo, id),
            }))}
            getRowKey={(row) => row.id}
            columns={[
              { key: 'cenario', header: 'Cenário', render: (row) => SCENARIO_LABELS[row.id] },
              {
                key: 'resultado',
                header: 'Resultado',
                numeric: true,
                render: (row) => formatCurrency(row.result),
              },
              {
                key: 'capital',
                header: 'Capital exigido',
                numeric: true,
                render: (row) => formatCurrency(row.peak),
              },
              {
                key: 'pico',
                header: 'Pico',
                numeric: true,
                render: (row) => formatMonth(row.peakMonth),
              },
              {
                key: 'payback',
                header: 'Payback',
                numeric: true,
                render: (row) => formatMonth(row.breakeven),
              },
              {
                key: 'tir',
                header: 'TIR',
                numeric: true,
                render: (row) => formatPercent(row.irr, 2),
              },
            ]}
          />
        </Card>
      ) : null}

      <Card title="Fluxo do Projeto">
        <DataTable
          caption="Fluxo mensal do projeto"
          rows={grade}
          getRowKey={(row) => row.mes}
          maxHeight={420}
          columns={[
            { key: 'mes', header: 'Mês', numeric: true, render: (row) => formatMonth(row.mes) },
            {
              key: 'vendas',
              header: 'Vendas líq. (un.)',
              numeric: true,
              render: (row) => formatNumber(row.vendas_liquidas),
            },
            {
              key: 'receita',
              header: 'Receita',
              numeric: true,
              render: (row) => formatCurrency(row.receita),
            },
            {
              key: 'gastos',
              header: 'Gastos',
              numeric: true,
              render: (row) => formatCurrency(row.gastos),
            },
            {
              key: 'antes',
              header: 'Antes do financ.',
              numeric: true,
              render: (row) => formatCurrency(row.antes_do_financiamento),
            },
            {
              key: 'saldo',
              header: 'Saldo mensal',
              numeric: true,
              render: (row) => formatCurrency(row.saldo_mensal),
            },
            {
              key: 'acum',
              header: 'Acumulado',
              numeric: true,
              render: (row) => formatCurrency(row.acumulado_apos),
            },
            {
              key: 'obra',
              header: 'Obra',
              numeric: true,
              render: (row) => formatPoints(row.evolucao_da_obra * 100),
            },
          ]}
        />
      </Card>

      <ProjectFlowSheet project={project} id={id} canAdjust={canAdjust} onChanged={onChanged} />
    </div>
  );
}

/* ------------------------------------------------ Cadastro ------------------------------------------------ */

export function ProjectCadastro({ project, id }: { project: EquityProject; id: string }) {
  const { dados } = project.empreendimento;
  return (
    <div className="flex flex-col gap-6">
      <Card
        title="Dados do projeto na planilha"
        description="Dado de fonte, com a data em que o sistema o conhece; não é ficha digitada. A fase é a que a planilha informa."
      >
        <FactList
          items={[
            ['Fase (planilha)', phaseLabel(dados?.fase ?? null)],
            ['VGV', formatCurrency(dados?.vgv ?? null)],
            ['Custo total', formatCurrency(dados?.custo_total ?? null)],
            ['Unidades', formatNumber(dados?.unidades ?? null)],
            ['Ticket médio', formatCurrency(dados?.ticket_medio ?? null)],
            ['Início', formatDate(dados?.inicio ?? null)],
            [
              'Cidade',
              dados?.cidade && dados.uf ? `${dados.cidade}/${dados.uf}` : (dados?.cidade ?? null),
            ],
            ['Conhecido desde', formatDate(dados?.vigente_desde ?? null)],
          ]}
        />
      </Card>
      <p className="text-body-md text-ink-mute">
        A identidade, o código da planilha, a SPE e o quadro societário moram no Cadastro.{' '}
        <Link
          href={`/cadastro/instrumentos?instrumento=${id}&ficha=participacao`}
          className="text-primary underline"
        >
          Abrir no Cadastro › Ativos
        </Link>
      </p>
    </div>
  );
}
