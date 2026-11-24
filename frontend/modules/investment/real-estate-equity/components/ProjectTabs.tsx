'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, TextInput } from '@/shared/components/ui/Field';
import { FactList } from '@/shared/components/ui/FactList';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState } from '@/shared/components/ui/States';
import { TimeSeriesChart } from '@/shared/components/ui/TimeSeriesChart';
import {
  formatCurrency,
  formatDate,
  formatMillions,
  formatNumber,
  formatPercent,
} from '@/shared/utils/format';

import type { EquityProject, Scenario } from '../schemas/equity.schemas';
import {
  CONSTRUCTION_BASIS_LABELS,
  formatMonth,
  formatPoints,
  formatStake,
  MILESTONE_LABELS,
  monthPoints,
  phaseLabel,
  SCENARIO_LABELS,
  scenarioOf,
  VALUATION_METHOD_LABELS,
} from '../utils/equityView';

const mi = (value: number, digits: number) => `${formatNumber(value / 1_000_000, digits)} mi`;

/** A troca do cenário de financiamento: sem (capital próprio) ou com (financiamento à produção). */
function ScenarioSwitch({
  value,
  onChange,
}: {
  value: Scenario;
  onChange: (scenario: Scenario) => void;
}) {
  const items = (Object.keys(SCENARIO_LABELS) as Scenario[]).map((id) => ({
    id,
    label: SCENARIO_LABELS[id],
  }));
  return (
    <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Cenário">
      <span className="micro-cap text-ink-mute">Cenário</span>
      {items.map((item) => (
        <Button
          key={item.id}
          size="sm"
          variant={value === item.id ? 'secondary' : 'ghost'}
          aria-pressed={value === item.id}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </Button>
      ))}
    </div>
  );
}

/* ----------------------------------------------- Panorama ----------------------------------------------- */

export function ProjectOverview({ project }: { project: EquityProject }) {
  const [scenario, setScenario] = useState<Scenario>('apos');
  const { metricas, projecao, obra } = project;

  if (!projecao) {
    return (
      <EmptyState title="Sem fluxo importado">
        Este empreendimento ainda não tem fluxo na planilha: os números projetados ficam vazios, e
        nada é estimado por premissa.
      </EmptyState>
    );
  }
  const s = scenarioOf(projecao.resumo, scenario);
  return (
    <div className="flex flex-col gap-6">
      <ScenarioSwitch value={scenario} onChange={setScenario} />
      <FiguresBand
        figures={[
          {
            label: 'Resultado projetado',
            value: formatMillions(s.result),
            status: 'estimated',
            context: SCENARIO_LABELS[scenario],
          },
          {
            label: 'TIR do projeto',
            value: formatPercent(s.irr, 1),
            status: 'estimated',
            context: 'Anual, sobre o fluxo mensal',
          },
          {
            label: 'Capital exigido',
            value: formatMillions(s.peak),
            status: 'estimated',
            context: `Pico em ${formatMonth(s.peakMonth)}`,
          },
          {
            label: 'Payback',
            value: formatMonth(s.breakeven),
            status: 'estimated',
            context: 'Volta ao positivo que ficou',
          },
        ]}
      />
      <FiguresBand
        figures={[
          {
            label: 'NAV (100% do projeto)',
            value: formatMillions(metricas.nav),
            status: 'estimated',
            context: project.ponte_do_nav.avaliado
              ? `Marcação de ${formatDate(project.ponte_do_nav.ultima_marcacao)}`
              : 'Estimativa do modelo, sem marcação',
          },
          {
            label: 'Aportado líquido (modelado)',
            value: formatMillions(metricas.aportado_liquido),
            context: `Aportado ${formatMillions(metricas.aportado)} · distribuído ${formatMillions(metricas.distribuido)}`,
          },
          {
            label: 'Ainda a aportar',
            value: formatMillions(metricas.capital_ainda_exigido),
            context: 'Do mês de referência em diante',
          },
          {
            label: 'Obra executada',
            value: formatPoints(obra.hoje?.pct ?? null),
            context:
              obra.base === 'construction_cost'
                ? 'Pelo custo cheio (sem parcelas)'
                : 'Pela linha de obra, financeira',
          },
        ]}
      />
      <Card
        title="Caixa acumulado do projeto"
        description={`${SCENARIO_LABELS[scenario]}. O pior ponto da curva é o capital exigido (${mi(s.peak, 1)}).`}
      >
        <TimeSeriesChart
          points={monthPoints(projecao.pontos, (p) =>
            scenario === 'apos' ? p.acumulado_apos : p.acumulado_antes
          )}
          label={`Caixa acumulado projetado, ${SCENARIO_LABELS[scenario].toLowerCase()}`}
          formatTick={(value, decimals) => mi(value, decimals)}
          formatValue={(value) => formatCurrency(value)}
          valueLabel="Caixa acumulado"
        />
      </Card>
    </div>
  );
}

/* ----------------------------------------------- Carteira ----------------------------------------------- */

export function ProjectPortfolio({ project }: { project: EquityProject }) {
  const sum = project.socios.reduce((acc, s) => acc + (s.percentual ?? 0), 0);
  const withoutPct = project.socios.filter((s) => s.percentual === null).length;
  return (
    <div className="flex flex-col gap-6">
      <Card
        title="Quem detém este empreendimento"
        description="O quadro societário direto da SPE, do Cadastro. A participação do fundo passa pela cadeia HDI, holding e SPE (veja o organograma); a fatia da HDI nas holdings não consta nos dados, e a efetiva fica incompleta."
      >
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

export function ProjectAnalysis({ project }: { project: EquityProject }) {
  const { obra, projecao, grade, medicoes, linha_do_tempo: timeline } = project;
  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          {
            label: 'Obra (total)',
            value: formatMillions(obra.total),
            context: CONSTRUCTION_BASIS_LABELS[obra.base],
          },
          {
            label: 'Janela da obra',
            value: `${formatMonth(obra.inicio)} a ${formatMonth(obra.fim)}`,
            context: `${formatNumber(obra.duracao_meses)} meses`,
          },
          {
            label: 'Pico mensal',
            value: formatMillions(obra.pico?.valor ?? null),
            context: formatMonth(obra.pico?.mes ?? null),
          },
          {
            label: 'Executado (financeiro)',
            value: formatPoints(obra.hoje?.pct ?? null),
            context:
              obra.hoje?.fase === 'pre'
                ? 'Antes da obra'
                : obra.hoje?.fase === 'post'
                  ? 'Obra concluída'
                  : 'Em obra',
          },
        ]}
      />

      <Card
        title="Curva de obra"
        description={`A linha de obra, não o custo cheio: a assistência técnica se arrasta anos depois das chaves (pós-obra de ${formatMillions(obra.pos_obra_total)}, até ${formatMonth(obra.pos_obra_ate)}). É a curva financeira; a medição física lançada pode diferir.`}
      >
        <TimeSeriesChart
          points={monthPoints(obra.pontos, (p) => p.pct)}
          label="Evolução financeira da obra, em % do total"
          formatTick={(value, decimals) => `${formatNumber(value, decimals)}%`}
          formatValue={(value) => `${formatNumber(value, 1)}%`}
          valueLabel="Obra executada"
        />
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Marcos" description="A primeira ocorrência de cada marco da planilha.">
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
        <Card
          title="Medições de obra e vendas"
          description="O avanço físico lançado, com data (o sistema anterior guardava um ponto só)."
        >
          <DataTable
            caption="Medições do empreendimento"
            rows={medicoes}
            getRowKey={(row) => row.data}
            emptyMessage="Nenhuma medição lançada."
            maxHeight={260}
            columns={[
              { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
              {
                key: 'obra',
                header: 'Obra',
                numeric: true,
                render: (row) => formatPoints(row.obra_pct, 2),
              },
              {
                key: 'vendas',
                header: 'Vendas',
                numeric: true,
                render: (row) => formatPoints(row.vendas_pct, 2),
              },
              {
                key: 'receita',
                header: 'Receita acumulada',
                numeric: true,
                render: (row) => formatCurrency(row.receita_acumulada),
              },
            ]}
          />
        </Card>
      </div>

      {timeline.financiamento_inicio ? (
        <Card
          title="Financiamento à produção"
          description="Lido das rubricas do fluxo: da primeira liberação à última amortização."
        >
          <FactList
            items={[
              ['Liberado', formatCurrency(timeline.financiado)],
              ['Amortizado', formatCurrency(timeline.amortizado)],
              [
                'Janela',
                `${formatMonth(timeline.financiamento_inicio)} a ${formatMonth(timeline.financiamento_fim)} (${formatNumber(timeline.financiamento_meses)} meses)`,
              ],
              ['Desligamento (quitação)', formatMonth(timeline.desligamento)],
            ]}
          />
        </Card>
      ) : null}

      {projecao ? (
        <Card
          title="Projeção de caixa nos dois cenários"
          description="O financiamento custa resultado e poupa capital próprio: o mesmo projeto, duas leituras."
        >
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
          <p className="mt-3 text-caption text-ink-mute">
            O financiamento custou {formatCurrency(projecao.resumo.custo_do_financiamento)} de
            resultado e poupou {formatCurrency(projecao.resumo.capital_poupado)} de capital próprio
            no pior mês.
          </p>
        </Card>
      ) : null}

      <Card
        title="Fluxo por rubrica"
        description="O que a planilha traz, mês a mês: as fórmulas da planilha modelo. A projeção deriva destas rubricas."
      >
        <DataTable
          caption="Fluxo mensal por rubrica"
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
    </div>
  );
}

/* ----------------------------------------------- Resultados ----------------------------------------------- */

export function ProjectResults({
  project,
  rate,
  onRateChange,
}: {
  project: EquityProject;
  rate: number;
  onRateChange: (rate: number) => void;
}) {
  const [draft, setDraft] = useState(String(rate));
  const { metricas, capital, marcacoes, ponte_do_nav: bridge, dcf } = project;
  const control = capital.controle;

  const applyRate = () => {
    const value = Number(draft.replace(',', '.'));
    if (Number.isFinite(value) && value >= -50 && value <= 100) onRateChange(value);
    else setDraft(String(rate));
  };

  return (
    <div className="flex flex-col gap-6">
      <Card
        title="Rentabilidade"
        description="Do projeto inteiro (100%), depois do financiamento. A TIR realizada usa o capital modelado e o NAV: mede o modelo contra o modelo."
      >
        <FactList
          items={[
            ['Resultado projetado', formatCurrency(metricas.resultado_projetado)],
            ['TIR projetada', formatPercent(metricas.tir_projetada, 2)],
            ['TIR realizada (capital modelado)', formatPercent(metricas.tir_realizada, 2)],
            ['Capital exigido', formatCurrency(metricas.capital_exigido)],
            ['Ainda a aportar', formatCurrency(metricas.capital_ainda_exigido)],
            [
              'Payback',
              `${formatMonth(metricas.payback)}${metricas.payback_meses !== null ? ` (${formatNumber(metricas.payback_meses)} meses do início)` : ''}`,
            ],
          ]}
        />
      </Card>

      <Card
        title="Aportes e distribuições (capital modelado)"
        description="São a necessidade de investimento e o retorno da planilha, cortados na data-base do projeto: capital modelado, não movimentação de caixa. O realizado fica vazio até haver extrato real do veículo."
      >
        {control?.aplicavel ? (
          <div className="mb-4">
            <FactList
              items={[
                ['Chamado (controle de capital)', formatCurrency(control.chamado)],
                ['Devolvido', formatCurrency(control.devolvido)],
                [
                  'Pico de exposição',
                  `${formatCurrency(control.pico)} em ${formatMonth(control.mes_do_pico)}`,
                ],
                ['Primeira chamada', formatMonth(control.primeira_chamada)],
                ['Primeira devolução', formatMonth(control.primeira_devolucao)],
                ['Payback do capital', formatMonth(control.payback)],
                ['TIR do cash-on-cash', formatPercent(control.tir, 2)],
              ]}
            />
          </div>
        ) : null}
        <DataTable
          caption="Aportes e distribuições modelados"
          rows={capital.movimentos}
          getRowKey={(row) => `${row.data}|${row.aporte}|${row.distribuicao}`}
          maxHeight={320}
          emptyMessage="Nenhum movimento até a data-base do projeto."
          columns={[
            { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
            {
              key: 'aporte',
              header: 'Aporte',
              numeric: true,
              render: (row) => (row.aporte === 0 ? '' : formatCurrency(row.aporte)),
            },
            {
              key: 'distribuicao',
              header: 'Distribuição',
              numeric: true,
              render: (row) => (row.distribuicao === 0 ? '' : formatCurrency(row.distribuicao)),
            },
            {
              key: 'acumulado',
              header: 'Caixa acumulado',
              numeric: true,
              render: (row) => formatCurrency(row.acumulado),
            },
          ]}
        />
      </Card>

      <Card
        title="Valuation e NAV"
        description={`O NAV é o valor do projeto inteiro (100%), não a fatia do fundo. ${bridge.avaliado ? `A marcação mais recente é de ${formatDate(bridge.ultima_marcacao)}.` : 'Sem marcação, é a estimativa do modelo (aportado líquido mais resultado projetado).'}`}
      >
        <FactList
          items={[
            ['NAV', formatCurrency(bridge.nav)],
            ['Aportado líquido', formatCurrency(bridge.aportado_liquido)],
            ['Valorização', formatCurrency(bridge.valorizacao)],
          ]}
        />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <DataTable
            caption="Marcações do ativo"
            rows={marcacoes}
            getRowKey={(row) => `${row.data}|${row.metodo}`}
            emptyMessage="Nenhuma marcação formal."
            columns={[
              { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
              {
                key: 'metodo',
                header: 'Método',
                render: (row) => VALUATION_METHOD_LABELS[row.metodo] ?? row.metodo,
              },
              {
                key: 'valor',
                header: 'Valor (100%)',
                numeric: true,
                render: (row) => formatCurrency(row.valor),
              },
            ]}
          />
          <DataTable
            caption="Ponte do NAV entre marcações"
            rows={bridge.periodos}
            getRowKey={(row) => `${row.data}|${row.metodo}`}
            emptyMessage="Sem períodos entre marcações."
            columns={[
              { key: 'data', header: 'Até', numeric: true, render: (row) => formatDate(row.data) },
              {
                key: 'aportes',
                header: 'Aportes',
                numeric: true,
                render: (row) => formatCurrency(row.aportes),
              },
              {
                key: 'dist',
                header: 'Distribuições',
                numeric: true,
                render: (row) => formatCurrency(row.distribuicoes),
              },
              {
                key: 'valorizacao',
                header: 'Valorização',
                numeric: true,
                render: (row) => formatCurrency(row.valorizacao),
              },
            ]}
          />
        </div>
      </Card>

      {dcf ? (
        <Card
          title="Fluxo descontado (DCF)"
          description="Desconta o fluxo que falta, da data de referência em diante (o passado já virou caixa). A taxa anual vira mensal por equivalência composta."
          actions={
            <form
              className="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                applyRate();
              }}
            >
              <Field label="Taxa (% a.a.)">
                <TextInput
                  className="tnum w-24"
                  inputMode="decimal"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onBlur={applyRate}
                />
              </Field>
            </form>
          }
        >
          <FiguresBand
            figures={[
              {
                label: 'Valor presente',
                value: formatCurrency(dcf.valor_presente),
                status: 'estimated',
                context: `A ${formatNumber(dcf.taxa, 1)}% a.a.`,
              },
              {
                label: 'Nominal',
                value: formatCurrency(dcf.nominal),
                context: `${formatNumber(dcf.meses)} meses, ${formatMonth(dcf.primeiro_mes)} a ${formatMonth(dcf.ultimo_mes)}`,
              },
            ]}
          />
          <div className="mt-4">
            <DataTable
              caption="Sensibilidade do valor presente à taxa"
              rows={dcf.sensibilidade}
              getRowKey={(row) => String(row.taxa)}
              columns={[
                {
                  key: 'taxa',
                  header: 'Taxa (% a.a.)',
                  numeric: true,
                  render: (row) => formatNumber(row.taxa, 1),
                },
                {
                  key: 'vp',
                  header: 'Valor presente',
                  numeric: true,
                  render: (row) => formatCurrency(row.valor_presente),
                },
              ]}
            />
          </div>
        </Card>
      ) : null}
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
          Abrir no Cadastro › Instrumentos
        </Link>
      </p>
    </div>
  );
}
