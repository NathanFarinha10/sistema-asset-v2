'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PartialDataBanner,
} from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { EMPTY_VALUE, formatDate, formatNumber, formatPercent } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type {
  DayReturn,
  OutsideAdjustment,
  PerformanceWindow,
} from '../schemas/performance.schemas';
import { getClassPerformance } from '../services/performance.service';
import {
  classLabel,
  comparisonReading,
  coverageNotice,
  detailKey,
  drawdownText,
  eventsHref,
  gapText,
  parseDetailKey,
  plural,
} from '../utils/performance';

import { ProvisionalPill } from './AlertPill';
import { ComparisonCell, WindowReturn } from './Cells';
import { MonthlyMatrix } from './MonthlyMatrix';
import { PerformanceChart } from './PerformanceChart';
import { SeriesTable } from './SeriesTable';

const loadDetail = (key: string) => {
  const { classId, asOf } = parseDetailKey(key);
  return getClassPerformance(classId, asOf);
};

export interface ClassDetailProps {
  classId: string;
  asOf: string | null;
  version: number;
  canEdit: boolean;
  /** Endereço do ranking ("← Ranking"). */
  backHref?: string;
  /** Sem `onRegister`, o botão de cadastrar benchmark não aparece. */
  onRegister?: (classId: string) => void;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div>
        <h3 className="text-heading-md text-ink-heading">{title}</h3>
        {hint ? <p className="text-caption text-ink-mute">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Figure({
  label,
  value,
  title,
  caption,
  seal = true,
}: {
  label: string;
  value: string;
  title?: string;
  caption?: string | null;
  seal?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-hairline bg-canvas p-5 shadow-level-1">
      <span className="micro-cap text-ink-mute">{label}</span>
      <span className="tnum text-figure-xl text-ink-heading" title={title}>
        {value}
      </span>
      {caption ? <span className="tnum text-caption text-ink-mute">{caption}</span> : null}
      {seal ? (
        <span>
          <StatusSeal status="managerial" />
        </span>
      ) : null}
    </div>
  );
}

function DayList({ title, days }: { title: string; days: DayReturn[] }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-hairline bg-canvas p-4">
      <h4 className="micro-cap text-ink-mute">{title}</h4>
      <ol className="flex flex-col gap-1">
        {days.slice(0, 5).map((day) => (
          <li key={day.data} className="tnum flex justify-between text-body-md text-ink">
            <span>{formatDate(day.data)}</span>
            <span>{formatPercent(day.retorno, 2, true)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A classe aberta: série inteira, gráfico, janelas, lâmina mensal, extremos e avisos. */
export function ClassDetail({
  classId,
  asOf,
  version,
  canEdit,
  backHref,
  onRegister,
}: ClassDetailProps) {
  const remote = useRemote(detailKey(classId, asOf, version), loadDetail);
  const detail = useLastReady(remote);
  const [view, setView] = useState<'chart' | 'table'>('chart');

  // Sem `backHref`, o detalhe é a própria página e não há para onde voltar.
  const back = backHref ? (
    <Link href={backHref} className="text-body-md text-primary underline-offset-2 hover:underline">
      ← Ranking
    </Link>
  ) : null;

  if (!detail && remote?.status === 'error') {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      </div>
    );
  }
  if (!detail) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <LoadingSkeleton variant="page" rows={6} />
      </div>
    );
  }

  const series = detail.serie_inteira;
  const benchmark = detail.benchmark;
  const notice = coverageNotice(benchmark, series.comparacao, detail.cobertura_do_benchmark);
  const avisos = detail.avisos;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          {back}
          <h2 className="text-heading-lg text-ink-heading">
            {classLabel(detail.fundo, detail.classe)}
          </h2>
          <p className="tnum text-body-md text-ink-secondary">
            Até {formatDate(detail.data_de_referencia)}, a última carteira até a data pedida.
          </p>
          <p className="flex flex-wrap items-center gap-2 text-body-md text-ink-secondary">
            <span>Benchmark:</span>
            {benchmark ? (
              <>
                <span className="font-medium text-ink">{benchmark.nome}</span>
                {benchmark.provisorio ? <ProvisionalPill /> : null}
                {benchmark.origem ? <span>· origem: {benchmark.origem}</span> : null}
                {benchmark.vigente_desde ? (
                  <span className="tnum">
                    · vigente desde {formatDate(benchmark.vigente_desde)}
                  </span>
                ) : null}
              </>
            ) : (
              <span className="text-ink-mute">{EMPTY_VALUE}</span>
            )}
          </p>
        </div>
        {canEdit && onRegister ? (
          <Button variant="secondary" onClick={() => onRegister(classId)}>
            Cadastrar benchmark
          </Button>
        ) : null}
      </div>

      {benchmark?.provisorio ? (
        <PartialDataBanner>
          Esta classe ainda não tem benchmark cadastrado: a comparação usa o CDI, como referência
          provisória.
        </PartialDataBanner>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Figure label="Retorno da série inteira" value={formatPercent(series.retorno, 2, true)} />
        <Figure
          label="Anualizado"
          value={formatPercent(series.anualizado, 2, true)}
          title={series.anualizado === null ? 'menos de 21 dias úteis de série' : undefined}
        />
        <Figure label="Volatilidade" value={formatPercent(series.volatilidade, 2)} />
        <Figure
          label="Drawdown máximo"
          value={formatPercent(series.drawdown_maximo, 2)}
          caption={drawdownText(series)}
        />
        <Figure
          label="Dias positivos × negativos"
          value={`${formatNumber(series.dias_positivos)} × ${formatNumber(series.dias_negativos)}`}
          caption={plural(series.dias_uteis, 'dia útil', 'dias úteis')}
        />
        <Figure
          label="Benchmark no trecho"
          value={formatPercent(series.comparacao?.benchmark, 2, true)}
          caption={comparisonReading(benchmark, series.comparacao)}
        />
      </div>
      {notice ? <PartialDataBanner>{notice}</PartialDataBanner> : null}

      <Section title="Retorno acumulado" hint="Classe contra benchmark, no mesmo eixo.">
        {detail.pontos.length === 0 ? (
          <EmptyState title="Sem série de cotas">
            Esta classe ainda não tem carteiras importadas.
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-4 shadow-level-1">
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setView(view === 'chart' ? 'table' : 'chart')}
              >
                {view === 'chart' ? 'Ver como tabela' : 'Ver como gráfico'}
              </Button>
            </div>
            {view === 'chart' ? (
              <PerformanceChart points={detail.pontos} benchmarkName={benchmark?.nome ?? null} />
            ) : (
              <SeriesTable points={detail.pontos} />
            )}
          </div>
        )}
      </Section>

      <Section title="Janelas">
        <DataTable<PerformanceWindow>
          caption="Retorno da classe em cada janela, com a comparação com o benchmark"
          rows={detail.janelas}
          getRowKey={(row) => row.janela}
          emptyMessage="Nenhuma janela disponível para esta classe."
          columns={[
            { key: 'nome', header: 'Janela', render: (row) => row.nome },
            {
              key: 'periodo',
              header: 'De – até',
              numeric: true,
              render: (row) => `${formatDate(row.base)} – ${formatDate(row.fim)}`,
            },
            {
              key: 'retorno',
              header: 'Retorno',
              numeric: true,
              render: (row) => <WindowReturn item={row} />,
            },
            {
              key: 'benchmark',
              header: 'Benchmark no trecho',
              numeric: true,
              render: (row) => formatPercent(row.comparacao?.benchmark, 2, true),
            },
            {
              key: 'leitura',
              header: 'Leitura',
              numeric: true,
              render: (row) => <ComparisonCell benchmark={benchmark} comparison={row.comparacao} />,
            },
          ]}
        />
      </Section>

      <Section title="Rentabilidade mensal">
        {detail.mensal.length === 0 ? (
          <EmptyState title="Sem meses na série">
            A lâmina aparece quando a classe tem carteiras importadas.
          </EmptyState>
        ) : (
          <MonthlyMatrix months={detail.mensal} />
        )}
      </Section>

      <Section title="Melhores e piores dias">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <DayList title="Melhores dias" days={series.melhores_dias} />
          <DayList title="Piores dias" days={series.piores_dias} />
        </div>
      </Section>

      {avisos.lacunas.length > 0 ? (
        <Section title="Lacunas na série">
          <ul className="flex flex-col gap-1 text-body-md text-ink-secondary">
            {avisos.lacunas.map((gap) => (
              <li key={`${gap.ultima_antes}|${gap.primeira_depois}`} className="tnum">
                {gapText(gap)}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {avisos.eventos_fora_do_ajuste.length > 0 ? (
        <Section
          title="Eventos fora do ajuste"
          hint="Eventos registrados que não entraram na cota ajustada."
        >
          <DataTable<OutsideAdjustment>
            caption="Eventos registrados que ficaram fora da cota ajustada"
            rows={avisos.eventos_fora_do_ajuste}
            getRowKey={(row) => `${row.data}|${row.tipo}|${row.motivo}`}
            maxHeight={320}
            columns={[
              {
                key: 'data',
                header: 'Data',
                numeric: true,
                render: (row) => formatDate(row.data),
              },
              { key: 'tipo', header: 'Tipo', render: (row) => row.tipo },
              { key: 'motivo', header: 'Motivo', render: (row) => row.motivo },
            ]}
          />
        </Section>
      ) : null}

      {avisos.candidatos_a_evento > 0 ? (
        <PartialDataBanner>
          A série sugere {plural(avisos.candidatos_a_evento, 'dia', 'dias')} que podem ser evento
          não registrado: sem o evento, o pagamento aparece como perda.{' '}
          <Link
            href={eventsHref(classId)}
            className="text-primary underline-offset-2 hover:underline"
          >
            Abrir Eventos de cota
          </Link>
        </PartialDataBanner>
      ) : null}
    </div>
  );
}
