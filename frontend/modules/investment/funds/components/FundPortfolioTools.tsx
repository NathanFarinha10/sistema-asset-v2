'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { downloadXlsx } from '@/shared/lib/exportXlsx';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { ComparisonRow } from '../schemas/funds.schemas';
import { getClassDifferences, getClassFees, getComparison } from '../services/funds.service';
import { comparisonSheets } from '../utils/comparisonExport';
import {
  byComparisonValueDesc,
  CHANGE_LABELS,
  COMPARISON_LABELS,
  filterComparison,
  fundsRateLabel,
  weekdayDate,
  type ComparisonFilter,
} from '../utils/portfolioTools';

import { deltaCell } from './deltaCell';

const loadComparison = (key: string) => {
  const [fundId, positionId] = key.split('|');
  return getComparison(fundId, positionId);
};
const loadFees = (key: string) => {
  const [fundId, classId, month, base] = key.split('|');
  return getClassFees(fundId, classId, new URLSearchParams({ mes: month, base }));
};

const FILTER_LABELS: Record<ComparisonFilter, string> = {
  mudou: 'Todas as Alterações',
  entrou: 'Entradas',
  saiu: 'Saídas',
  alterado: 'Variações',
  todos: 'Todos',
};

/** O cabeçalho comum das ferramentas: o título à esquerda, a data da carteira à direita. */
export function ToolHeader({
  title,
  dateControl,
  extra,
}: {
  title: string;
  dateControl: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-heading-lg text-ink-heading">{title}</h2>
      <div className="flex flex-wrap items-center gap-3">
        {extra}
        {dateControl}
      </div>
    </div>
  );
}

const pu = (value: number | null) => (value === null ? '—' : formatNumber(value, 8));
const qty = (value: number | null) => (value === null ? '—' : formatNumber(value, 6));

/**
 * A carteira contra a anterior da mesma classe, linha a linha. O que entrou ou saiu não é
 * compra nem venda: é só a diferença entre duas carteiras.
 */
export function ComparisonPanel({
  fundId,
  fundName,
  className,
  positionId,
  dateControl,
}: {
  fundId: string;
  fundName: string;
  className: string;
  positionId: string;
  dateControl: ReactNode;
}) {
  const remote = useRemote(`${fundId}|${positionId}`, loadComparison);
  const [filter, setFilter] = useState<ComparisonFilter>('mudou');
  const [exporting, setExporting] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const loaded = remote?.status === 'ready' ? remote.data : null;
  const canExport = Boolean(loaded?.anterior && loaded.comparacao);

  // Exporta o que a tela mostra: a visão escolhida, do maior valor para o menor.
  const exportExcel = async () => {
    if (!loaded?.anterior || !loaded.comparacao) return;
    setExporting({ busy: true, error: null });
    try {
      const { name, sheets } = comparisonSheets(
        { carteira: loaded.carteira, anterior: loaded.anterior, totais: loaded.comparacao.totais },
        byComparisonValueDesc(filterComparison(loaded.comparacao.linhas, filter)),
        { fundName, className, viewLabel: FILTER_LABELS[filter] }
      );
      await downloadXlsx(name, sheets);
      setExporting({ busy: false, error: null });
    } catch (error) {
      setExporting({
        busy: false,
        error: error instanceof Error ? error.message : 'A planilha não foi gerada.',
      });
    }
  };

  const header = (
    <ToolHeader
      title="Comparação Diária"
      dateControl={
        <>
          {dateControl}
          <Button
            variant="secondary"
            onClick={() => void exportExcel()}
            disabled={!canExport || exporting.busy}
          >
            {exporting.busy ? 'Gerando…' : 'Exportar Excel'}
          </Button>
        </>
      }
    />
  );

  if (remote?.status === 'loading') {
    return (
      <section className="flex flex-col gap-4">
        {header}
        <LoadingSkeleton variant="table" rows={6} />
      </section>
    );
  }
  if (remote?.status === 'error') {
    return (
      <section className="flex flex-col gap-4">
        {header}
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      </section>
    );
  }
  if (remote?.status !== 'ready') return null;
  const { anterior, comparacao } = remote.data;

  if (!anterior || !comparacao) {
    return (
      <section className="flex flex-col gap-4">
        {header}
        <EmptyState title="Sem carteira anterior">
          Esta classe não tem carteira anterior para comparar.
        </EmptyState>
      </section>
    );
  }

  const rows = byComparisonValueDesc(filterComparison(comparacao.linhas, filter));
  const q = comparacao.quantidades;

  return (
    <section className="flex flex-col gap-4">
      {header}
      {exporting.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {exporting.error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <FilterChips<ComparisonFilter>
          label="Filtrar a comparação"
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'mudou', label: FILTER_LABELS.mudou, count: q.entrou + q.saiu + q.alterado },
            { id: 'entrou', label: FILTER_LABELS.entrou, count: q.entrou },
            { id: 'saiu', label: FILTER_LABELS.saiu, count: q.saiu },
            { id: 'alterado', label: FILTER_LABELS.alterado, count: q.alterado },
            { id: 'todos', label: FILTER_LABELS.todos, count: comparacao.linhas.length },
          ]}
        />
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-md text-ink-secondary">
          <span>
            Comparativo com a carteira de <span className="tnum">{formatDate(anterior.data)}</span>
          </span>
          <span className="rounded-full bg-canvas-cream px-3 py-1 text-ink">
            Variação Total:{' '}
            <span className="tnum font-medium text-ink-heading">
              {formatCurrency(comparacao.totais.variacao)}
            </span>
          </span>
        </p>
      </div>{' '}
      {rows.length === 0 ? (
        <EmptyState title="Nada nesta visão">Troque o filtro para ver as outras linhas.</EmptyState>
      ) : (
        <DataTable
          caption="Carteira contra a anterior"
          rows={rows}
          getRowKey={(row: ComparisonRow) => row.chave}
          density="dense"
          maxHeight="none"
          stickyFirstColumn
          columns={[
            { key: 'ativo', header: 'Ativo', width: '18rem', render: (row) => row.descricao },
            {
              key: 'situacao',
              header: 'Situação',
              // A etiqueta da situação e, ao lado, uma de contorno por grandeza que mudou; sem quebra.
              render: (row) => (
                <span className="inline-flex items-center gap-1.5">
                  <Pill tone={row.categoria === 'igual' ? 'neutral' : 'gold'}>
                    {COMPARISON_LABELS[row.categoria]}
                  </Pill>
                  {row.mudancas.map((m) => (
                    <Pill key={m} tone="tag">
                      {CHANGE_LABELS[m]}
                    </Pill>
                  ))}
                </span>
              ),
            },
            {
              key: 'qtd',
              header: 'Quantidade',
              numeric: true,
              render: (row) => qty(row.hoje?.quantidade ?? null),
            },
            {
              key: 'qtd0',
              header: 'Qtd. anterior',
              numeric: true,
              render: (row) => qty(row.anterior?.quantidade ?? null),
            },
            {
              key: 'dqtd',
              header: 'Δ quantidade',
              numeric: true,
              render: (row) =>
                row.variacao_quantidade === null || row.variacao_quantidade === 0
                  ? '—'
                  : qty(row.variacao_quantidade),
            },
            {
              key: 'dqtd_valor',
              header: 'Δ quantidade (R$)',
              numeric: true,
              // A variação × o PU: uma ordem de grandeza, não um valor lançado.
              render: (row) =>
                row.variacao_quantidade === null ||
                row.variacao_quantidade === 0 ||
                row.valor_da_variacao_quantidade === null
                  ? '—'
                  : formatCurrency(row.valor_da_variacao_quantidade),
            },
            { key: 'pu', header: 'PU', numeric: true, render: (row) => pu(row.hoje?.pu ?? null) },
            {
              key: 'pu0',
              header: 'PU anterior',
              numeric: true,
              render: (row) => pu(row.anterior?.pu ?? null),
            },
            {
              key: 'dpu',
              header: 'Δ PU',
              numeric: true,
              render: (row) =>
                deltaCell(
                  row.variacao_pu === null ? null : pu(row.variacao_pu),
                  row.variacao_pu_pct
                ),
            },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => formatCurrency(row.hoje?.valor ?? 0),
            },
            {
              key: 'valor0',
              header: 'Valor anterior',
              numeric: true,
              render: (row) => formatCurrency(row.anterior?.valor ?? 0),
            },
            {
              key: 'variacao',
              header: 'Variação',
              numeric: true,
              render: (row) =>
                deltaCell(formatCurrency(row.variacao_valor), row.variacao_valor_pct),
            },
          ]}
        />
      )}
    </section>
  );
}

const BASES = [252, 360, 365] as const;

/**
 * A previsão das taxas de administração e gestão da classe na competência, dia a dia: a taxa
 * cadastrada × o PL do dia anterior ÷ a base. É simulação, não valor cobrado nem pago; quem
 * compara com o que o administrador provisionou é o analista, na aba Provisões.
 */
export function FeesPanel({
  fundId,
  classId,
  month,
  dateControl,
}: {
  fundId: string;
  classId: string;
  month: string;
  dateControl: ReactNode;
}) {
  const [base, setBase] = useState<(typeof BASES)[number]>(252);
  const remote = useRemote(`${fundId}|${classId}|${month}|${base}`, loadFees);
  const baseControl = (
    <div className="flex items-center gap-3">
      <StatusSeal status="estimated" />
      <label className="flex items-center gap-2">
        <span className="micro-cap text-ink-mute">Base</span>
        <select
          value={base}
          onChange={(event) => setBase(Number(event.target.value) as (typeof BASES)[number])}
          className="h-8 rounded-full border border-hairline-input bg-canvas px-3 text-button-sm text-ink focus:border-primary focus:outline-none"
        >
          {BASES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
  const header = (
    <ToolHeader title="Previsão de Taxas" dateControl={dateControl} extra={baseControl} />
  );

  if (remote?.status === 'loading') {
    return (
      <section className="flex flex-col gap-6">
        {header}
        <LoadingSkeleton variant="table" rows={6} />
      </section>
    );
  }
  if (remote?.status === 'error') {
    return (
      <section className="flex flex-col gap-6">
        {header}
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      </section>
    );
  }
  if (remote?.status !== 'ready') return null;
  const { apropriacao: a } = remote.data;

  if (a.dias.length === 0) {
    const noBase = a.dias_sem_base.length > 0;
    return (
      <section className="flex flex-col gap-6">
        {header}
        <EmptyState
          title={noBase ? 'Sem PL anterior para apropriar' : 'Sem carteira na competência'}
        >
          {noBase
            ? `Não há carteira antes de ${a.dias_sem_base.map((d) => formatDate(d)).join(', ')} para servir de base. Escolha uma data de um mês com carteira nos dias anteriores.`
            : `Não há dia com carteira em ${month.slice(5)}/${month.slice(0, 4)} para apropriar.`}
        </EmptyState>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        {header}
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Administração apropriada', formatCurrency(a.administracao)],
            ['Gestão apropriada', formatCurrency(a.gestao)],
            ['Total no mês', formatCurrency(a.total)],
            ['Custo efetivo anual', fundsRateLabel(a.custo_efetivo_aa)],
          ].map(([term, value]) => (
            <div key={term} className="flex flex-col gap-1">
              <dt className="text-caption text-ink-mute">{term}</dt>
              <dd className="tnum text-heading-md text-ink-heading">{value}</dd>
            </div>
          ))}
        </dl>
        {a.dias_sem_base.length > 0 ? (
          <p role="alert" className="text-body-md text-overdue">
            Sem PL anterior para apropriar: {a.dias_sem_base.map((d) => formatDate(d)).join(', ')}.
          </p>
        ) : null}

        <DataTable
          caption="Apropriação diária"
          rows={a.dias}
          getRowKey={(row) => row.data}
          density="dense"
          maxHeight={420}
          columns={[
            { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
            {
              key: 'base',
              header: 'PL de base',
              numeric: true,
              render: (row) => formatCurrency(row.pl_base),
            },
            {
              key: 'adm',
              header: 'Administração',
              numeric: true,
              render: (row) => formatCurrency(row.administracao),
            },
            {
              key: 'adm_acumulada',
              header: 'Adm. acumulada',
              numeric: true,
              render: (row) => formatCurrency(row.administracao_acumulada),
            },
            {
              key: 'gestao',
              header: 'Gestão',
              numeric: true,
              render: (row) => formatCurrency(row.gestao),
            },
            {
              key: 'gestao_acumulada',
              header: 'Gestão acumulada',
              numeric: true,
              render: (row) => formatCurrency(row.gestao_acumulada),
            },
            {
              key: 'acumulado',
              header: 'Total acumulado',
              numeric: true,
              render: (row) => formatCurrency(row.total_acumulado),
            },
          ]}
        />
      </div>
    </section>
  );
}
const loadDifferences = (key: string) => {
  const [fundId, classId, month] = key.split('|');
  return getClassDifferences(fundId, classId, month);
};

/**
 * As diferenças de quantidade entre carteiras vizinhas da classe no mês. Não são operações: a
 * operação nasce de boleta ou de evento, e isto é o que se investiga quando falta uma e o outro.
 */
export function QuantityDifferencesPanel({
  fundId,
  classId,
  month,
}: {
  fundId: string;
  classId: string;
  month: string;
}) {
  const remote = useRemote(`${fundId}|${classId}|${month}`, loadDifferences);
  const title = (
    <div className="flex flex-col gap-1">
      <h3 className="text-heading-md text-ink-heading">Diferenças entre carteiras</h3>
      <p className="text-caption text-ink-mute">
        A quantidade que mudou de uma carteira para a seguinte. Não são operações: operação vem de
        boleta ou de evento, e o valor é aproximado (variação × PU). A soma do dia só conta os
        papéis que estão nas duas carteiras.
      </p>
    </div>
  );

  if (remote?.status === 'loading') {
    return (
      <section className="flex flex-col gap-3">
        {title}
        <LoadingSkeleton variant="table" rows={4} />
      </section>
    );
  }
  if (remote?.status === 'error') {
    return (
      <section className="flex flex-col gap-3">
        {title}
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      </section>
    );
  }
  if (remote?.status !== 'ready') return null;
  const { dias } = remote.data;

  if (dias.length === 0) {
    return (
      <section className="flex flex-col gap-3">
        {title}
        <EmptyState title="Nenhuma diferença de quantidade">
          As carteiras de {month.slice(5)}/{month.slice(0, 4)} não mudam de quantidade entre si.
        </EmptyState>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      {title}
      <div className="flex flex-col gap-4">
        {dias.map((dia) => (
          <div
            key={dia.data}
            className="overflow-hidden rounded-lg border border-hairline bg-canvas"
          >
            <div className="flex items-center justify-between gap-3 bg-canvas-soft px-4 py-2.5 text-body-md">
              <span className="tnum font-medium text-ink-heading">
                {weekdayDate(dia.data)}
                <span className="font-normal text-ink-mute">
                  {' '}
                  · contra {formatDate(dia.carteira_anterior)}
                </span>
              </span>
              <span className="tnum text-ink-secondary">
                ≈ {formatCurrency(dia.soma_aproximada)}
              </span>
            </div>
            <ul>
              {dia.itens.map((item) => (
                <li
                  key={item.chave}
                  className="flex items-center gap-4 border-t border-hairline px-4 py-2.5"
                >
                  <Pill tone={item.sentido === 'reducao' ? 'gold' : 'neutral'}>
                    {item.presenca === 'entrou'
                      ? 'Entrou'
                      : item.presenca === 'saiu'
                        ? 'Saiu'
                        : item.sentido === 'reducao'
                          ? 'Redução'
                          : 'Aumento'}
                  </Pill>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-body-md text-ink">{item.descricao}</span>
                    <span className="tnum text-caption text-ink-mute">
                      {formatNumber(item.variacao_quantidade, 6)}
                      {item.pu === null ? '' : ` × ${formatCurrency(item.pu)}`}
                    </span>
                  </span>
                  <span className="tnum text-body-md text-ink">
                    {item.valor_aproximado === null
                      ? '—'
                      : `≈ ${formatCurrency(item.valor_aproximado)}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
