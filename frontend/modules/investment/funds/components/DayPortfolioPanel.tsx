'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { downloadXlsx } from '@/shared/lib/exportXlsx';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber, formatPercent } from '@/shared/utils/format';

import type { DayPortfolio } from '../schemas/funds.schemas';
import { getDayPortfolio } from '../services/funds.service';
import { costExplanation, totalResultFigure } from '../utils/dayPortfolioCost';
import { dayPortfolioSheets } from '../utils/dayPortfolioExport';
import { byValueDesc } from '../utils/dayPortfolioView';

const load = (key: string) => {
  const [ids, query = ''] = key.split('?');
  const [fundId, positionId] = ids.split('|');
  return getDayPortfolio(fundId, positionId, new URLSearchParams(query));
};

const DIRECTION_LABELS: Record<string, string> = { C: 'A receber', D: 'A pagar' };

/**
 * A célula do custo: o número que o motor devolveu, com a explicação de onde saiu o custo no
 * `title`; sem custo, o traço e a razão (nada é deduzido da diferença entre carteiras).
 */
function CostCell({
  line,
  value,
  children,
}: {
  line: DayPortfolio['linhas'][number];
  value: number | null;
  children: ReactNode;
}) {
  if (value === null) {
    return (
      <span className="text-ink-mute" title={costExplanation(line)}>
        —
      </span>
    );
  }
  return <span title={costExplanation(line)}>{children}</span>;
}

/**
 * A carteira do dia (pacote pagina-fundo, "Carteira › Posição do dia"): os seis números em
 * uma linha (com a variação do PL contra a carteira anterior), os ativos e as provisões, do maior
 * valor para o menor, e a exportação para Excel.
 */
export function DayPortfolioPanel({
  fundId,
  fundName,
  className,
  positionId,
  query,
  multiClassMemory,
  dateControl,
}: {
  fundId: string;
  fundName: string;
  className: string;
  positionId: string;
  query: string;
  /** Memória de cálculo de fundo com várias classes: as linhas são do fundo inteiro. */
  multiClassMemory: boolean;
  /** O seletor de data da carteira, que fica no cabeçalho ao lado do botão de exportar. */
  dateControl: ReactNode;
}) {
  const remote = useRemote(`${fundId}|${positionId}?${query}`, load);
  const [exporting, setExporting] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const loaded = remote?.status === 'ready' ? remote.data : null;

  const exportExcel = async () => {
    if (!loaded) return;
    setExporting({ busy: true, error: null });
    try {
      const { name, sheets } = dayPortfolioSheets(loaded, { fundName, className });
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
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-heading-lg text-ink-heading">Posição do dia</h2>
      <div className="flex flex-wrap items-center gap-3">
        {dateControl}
        <Button
          variant="secondary"
          onClick={() => void exportExcel()}
          disabled={!loaded || exporting.busy}
        >
          {exporting.busy ? 'Gerando…' : 'Exportar Excel'}
        </Button>
      </div>
    </div>
  );

  if (remote?.status === 'loading') {
    return (
      <section className="flex flex-col gap-3">
        {header}
        <LoadingSkeleton variant="table" rows={6} />
      </section>
    );
  }
  if (remote?.status === 'error') {
    return (
      <section className="flex flex-col gap-3">
        {header}
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      </section>
    );
  }
  if (!loaded) return null;
  const d: DayPortfolio = loaded;
  const c = d.carteira;

  return (
    <section className="flex flex-col gap-3">
      {header}
      {c.concilia ? null : (
        <p className="text-caption text-overdue">Valores da carteira divergentes</p>
      )}
      {exporting.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {exporting.error}
        </p>
      ) : null}

      <FiguresBand
        dense
        figures={[
          {
            label: 'PL',
            value: formatCurrency(c.pl),
            // A variação do PL contra a carteira anterior (muda também com aporte e resgate).
            context:
              d.variacao_pl_pct !== null && d.anterior
                ? `${formatPercent(d.variacao_pl_pct / 100, 2, true)} vs ${formatDate(d.anterior.data)}`
                : undefined,
          },
          { label: 'Cota patrimonial', value: formatNumber(c.cota, 8) },
          { label: 'Quantidade de cotas', value: formatNumber(c.cotas, 6) },
          { label: 'Total de ativos', value: formatCurrency(c.total_ativos) },
          { label: 'A receber', value: formatCurrency(c.a_receber) },
          { label: 'A pagar', value: formatCurrency(c.a_pagar) },
          {
            label: 'Resultado Acumulado Total',
            ...totalResultFigure(d.resultado_acumulado),
            // Depende de uma premissa (o custo parte da primeira carteira com o ativo).
            status: 'estimated',
          },
        ]}
      />

      <DataTable
        caption="Ativos da carteira"
        rows={byValueDesc(d.linhas)}
        getRowKey={(row) => String(row.ordem)}
        density="dense"
        maxHeight="none"
        stickyFirstColumn
        columns={[
          {
            key: 'ativo',
            header: 'Ativo',
            render: (row) => (
              <span className="flex flex-col">
                <span>{row.descricao}</span>
                {row.instrumento_id ? null : (
                  <span className="text-caption text-ink-mute">sem instrumento no cadastro</span>
                )}
              </span>
            ),
          },
          {
            key: 'tipo',
            header: 'Tipo do ativo',
            render: (row) => row.classe_ativo?.nome ?? '—',
          },
          {
            key: 'codigo',
            header: 'Código',
            // O código que repete o nome do ativo não aparece de novo.
            render: (row) =>
              row.codigo && row.codigo !== row.descricao ? (
                <span className="tnum">{row.codigo}</span>
              ) : (
                '—'
              ),
          },
          {
            key: 'isin',
            header: 'ISIN',
            render: (row) => (row.isin ? <span className="tnum">{row.isin}</span> : '—'),
          },
          {
            key: 'indexador',
            header: 'Indexador e taxa',
            render: (row) =>
              row.indexador ? (
                <span className="tnum">
                  {row.indexador}
                  {row.taxa !== null ? ` · ${formatNumber(row.taxa, 2)}%` : ''}
                </span>
              ) : (
                '—'
              ),
          },
          {
            key: 'venc',
            header: 'Vencimento',
            numeric: true,
            render: (row) => formatDate(row.vencimento),
          },
          {
            key: 'quantidade',
            header: 'Quantidade',
            numeric: true,
            render: (row) => formatNumber(row.quantidade, 6),
          },
          { key: 'pu', header: 'PU', numeric: true, render: (row) => formatNumber(row.pu, 8) },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (row) => formatCurrency(row.valor),
          },
          {
            key: 'rentabilidade_acumulada',
            header: 'Rentabilidade Acumulada',
            numeric: true,
            render: (row) => (
              <CostCell line={row} value={row.rentabilidade_acumulada_pct}>
                {row.rentabilidade_acumulada_pct === null
                  ? null
                  : formatPercent(row.rentabilidade_acumulada_pct / 100, 2, true)}
              </CostCell>
            ),
          },
          {
            key: 'resultado_acumulado',
            header: 'Resultado Acumulado',
            numeric: true,
            render: (row) => (
              <CostCell line={row} value={row.resultado_acumulado}>
                {row.resultado_acumulado === null ? null : formatCurrency(row.resultado_acumulado)}
              </CostCell>
            ),
          },
          {
            key: 'pct',
            header: '% do PL',
            numeric: true,
            render: (row) => (row.pct_pl === null ? '—' : `${formatNumber(row.pct_pl, 2)}%`),
          },
          {
            key: 'pdd',
            header: 'PDD (%)',
            numeric: true,
            render: (row) => (row.pdd_pct === null ? '—' : `${formatNumber(row.pdd_pct, 2)}%`),
          },
          {
            key: 'pdd_valor',
            header: 'PDD (R$)',
            numeric: true,
            render: (row) => (row.pdd_valor === null ? '—' : formatCurrency(row.pdd_valor)),
          },
        ]}
      />
      {multiClassMemory ? (
        <p className="text-caption text-ink-mute">
          Na memória de cálculo de um fundo com várias classes, as linhas são os ativos do fundo
          inteiro; o PL e a cota são os da classe.
        </p>
      ) : null}

      <div className="flex flex-col gap-3">
        <h4 className="text-heading-md text-ink-heading">Provisões</h4>
        {d.provisoes.length === 0 ? (
          <p className="text-body-md text-ink-mute">A carteira não traz provisões.</p>
        ) : (
          <DataTable
            caption="Provisões da carteira"
            rows={byValueDesc(d.provisoes)}
            getRowKey={(row) => `${row.codigo}|${row.sentido}|${row.data}|${row.valor}`}
            density="dense"
            maxHeight={320}
            columns={[
              {
                key: 'codigo',
                header: 'Código',
                render: (row) => <span className="tnum">{row.codigo ?? '—'}</span>,
              },
              {
                key: 'apelido',
                header: 'Identificação',
                render: (row) => (row.apelido ? <Pill tone="tag">{row.apelido}</Pill> : '—'),
              },
              {
                key: 'sentido',
                header: 'Sentido',
                render: (row) =>
                  row.sentido ? (DIRECTION_LABELS[row.sentido] ?? row.sentido) : '—',
              },
              { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
              {
                key: 'valor',
                header: 'Valor',
                numeric: true,
                render: (row) => formatCurrency(row.valor),
              },
            ]}
          />
        )}
      </div>
    </section>
  );
}
