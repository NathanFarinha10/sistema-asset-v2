'use client';

import { useState } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { PanelSection } from '@/shared/components/ui/FactList';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { formatCurrency, formatDate, formatNumber, formatPercent } from '@/shared/utils/format';

import type { DailyStatement } from '../services/dailyPortfolio.service';

type Tab = 'leitura' | 'balanco' | 'ponte' | 'posicoes' | 'composicao' | 'provisoes';
type PositionFilter = 'todas' | 'mudaram' | 'nova' | 'encerrada' | 'quantidade' | 'preco';
type Row = DailyStatement['balanco'][number];
type Position = DailyStatement['posicoes'][number];

const SITUATIONS: Record<Position['situacao'], string> = {
  nova: 'Nova',
  encerrada: 'Encerrada',
  quantidade: 'Quantidade',
  preco: 'Preço',
  saldo: 'Saldo',
  igual: 'Sem mudança',
};

const asUnit = (value: number | null, unit: Row['unidade']) => {
  if (value === null) return null;
  if (unit === 'cotas') return formatNumber(value, 6);
  if (unit === 'cota') return formatNumber(value, 8);
  return formatCurrency(value);
};

/** Barra de peso: o fio azul cresce com a participação no PL (valor já calculado pelo motor). */
function WeightBar({ weight }: { weight: number | null }) {
  if (weight === null) return null;
  const width = Math.min(100, Math.max(0, Math.abs(weight) * 100));
  return (
    <span className="flex items-center justify-end gap-2">
      <span aria-hidden className="h-1.5 w-24 rounded-full bg-canvas-soft">
        <span className="block h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
      </span>
      <span className="tnum w-16 text-right">{formatPercent(weight, 2)}</span>
    </span>
  );
}

function Reading({ statement }: { statement: DailyStatement }) {
  const bridge = statement.ponte;
  return (
    <div className="flex flex-col gap-4">
      {bridge ? (
        <FiguresBand
          figures={[
            { label: 'Resultado do dia', value: formatCurrency(bridge.resultado) },
            { label: 'Rentabilidade da cota', value: formatPercent(bridge.rentabilidade, 4, true) },
            { label: 'Captação líquida implícita', value: formatCurrency(bridge.captacao_liquida) },
            {
              label: 'Variação do PL',
              value: formatCurrency(bridge.pl_atual - bridge.pl_anterior),
            },
          ]}
        />
      ) : null}
      <ul className="flex flex-col gap-2">
        {statement.leitura.map((sentence) => (
          <li
            key={sentence}
            className={
              sentence.startsWith('Atenção') ? 'text-overdue' : 'text-body-md text-ink-secondary'
            }
          >
            {sentence}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Balance({ statement }: { statement: DailyStatement }) {
  const hasParallel = statement.balanco.some((row) => row.paralela !== null);
  const hasPrevious = statement.data_anterior !== null;
  const label = (row: Row) =>
    row.tipo === 'item' ? (
      <span className="pl-4">{row.rotulo}</span>
    ) : (
      <span className="font-semibold">{row.rotulo}</span>
    );
  return (
    <DataTable
      caption="Balanço da carteira consolidada"
      rows={statement.balanco}
      getRowKey={(row) => row.id}
      density="dense"
      maxHeight="none"
      columns={[
        { key: 'conta', header: 'Conta', render: label },
        ...(hasPrevious
          ? [
              {
                key: 'anterior',
                header: `Anterior · ${formatDate(statement.data_anterior)}`,
                numeric: true,
                render: (row: Row) => asUnit(row.anterior, row.unidade),
              },
            ]
          : []),
        {
          key: 'atual',
          header: `Consolidada · ${formatDate(statement.data)}`,
          numeric: true,
          render: (row: Row) => asUnit(row.atual, row.unidade),
        },
        ...(hasPrevious
          ? [
              {
                key: 'variacao',
                header: 'Variação',
                numeric: true,
                render: (row: Row) => asUnit(row.variacao, row.unidade),
              },
            ]
          : []),
        ...(hasParallel
          ? [
              {
                key: 'paralela',
                header: 'Paralela (livro)',
                numeric: true,
                render: (row: Row) => asUnit(row.paralela, row.unidade),
              },
            ]
          : []),
        {
          key: 'peso',
          header: 'Peso no PL',
          numeric: true,
          render: (row: Row) => (row.unidade === 'valor' ? <WeightBar weight={row.peso} /> : null),
        },
      ]}
    />
  );
}

function Bridge({ statement }: { statement: DailyStatement }) {
  const bridge = statement.ponte;
  if (!bridge) {
    return (
      <p className="text-body-md text-ink-secondary">
        Sem carteira anterior publicada, não há como explicar a variação do PL.
      </p>
    );
  }
  const steps = [
    {
      id: 'anterior',
      rotulo: `PL da carteira anterior (${formatDate(statement.data_anterior)})`,
      valor: bridge.pl_anterior,
      nota: 'Ponto de partida',
    },
    {
      id: 'resultado',
      rotulo: '(+) Resultado do dia',
      valor: bridge.resultado,
      nota: `Cotas anteriores × variação da cota (${formatNumber(bridge.variacao_da_cota, 8)})`,
    },
    {
      id: 'captacao',
      rotulo: '(+) Captação líquida implícita',
      valor: bridge.captacao_liquida,
      nota: `Variação de ${formatNumber(bridge.variacao_das_cotas, 6)} cotas, à cota do dia`,
    },
    {
      id: 'diferenca',
      rotulo: '(+) Diferença de arredondamento',
      valor: bridge.diferenca,
      nota: 'PL informado menos cotas × cota',
    },
    {
      id: 'atual',
      rotulo: `(=) PL da carteira consolidada (${formatDate(statement.data)})`,
      valor: bridge.pl_atual,
      nota: 'Fecha com o PL informado',
    },
  ];
  return (
    <div className="flex flex-col gap-4">
      <DataTable
        caption="Ponte do patrimônio líquido"
        rows={steps}
        getRowKey={(row) => row.id}
        density="dense"
        maxHeight="none"
        columns={[
          { key: 'passo', header: 'Passo', render: (row) => row.rotulo },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (row) => formatCurrency(row.valor),
          },
          {
            key: 'nota',
            header: 'Como se lê',
            render: (row) => <span className="text-ink-secondary">{row.nota}</span>,
          },
        ]}
      />
      <DataTable
        caption="Variação por conta"
        rows={statement.contas}
        getRowKey={(row) => row.id}
        density="dense"
        maxHeight="none"
        emptyMessage="Sem variação por conta."
        columns={[
          { key: 'conta', header: 'Variação por conta', render: (row) => row.rotulo },
          {
            key: 'anterior',
            header: 'Anterior',
            numeric: true,
            render: (row) => formatCurrency(row.anterior),
          },
          {
            key: 'atual',
            header: 'Consolidada',
            numeric: true,
            render: (row) => formatCurrency(row.atual),
          },
          {
            key: 'variacao',
            header: 'Variação',
            numeric: true,
            render: (row) => formatCurrency(row.variacao),
          },
        ]}
      />
    </div>
  );
}

function Positions({ statement }: { statement: DailyStatement }) {
  const [filter, setFilter] = useState<PositionFilter>('mudaram');
  const count = (test: (item: Position) => boolean) => statement.posicoes.filter(test).length;
  const rows = statement.posicoes.filter((item) => {
    if (filter === 'todas') return true;
    if (filter === 'mudaram') return item.situacao !== 'igual';
    return item.situacao === filter;
  });
  return (
    <div className="flex flex-col gap-3">
      <FilterChips
        label="Filtrar posições"
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'mudaram', label: 'Mudaram', count: count((item) => item.situacao !== 'igual') },
          { id: 'nova', label: 'Novas', count: count((item) => item.situacao === 'nova') },
          {
            id: 'encerrada',
            label: 'Encerradas',
            count: count((item) => item.situacao === 'encerrada'),
          },
          {
            id: 'quantidade',
            label: 'Quantidade',
            count: count((item) => item.situacao === 'quantidade'),
          },
          { id: 'preco', label: 'Preço', count: count((item) => item.situacao === 'preco') },
          { id: 'todas', label: 'Todas', count: statement.posicoes.length },
        ]}
      />
      <DataTable
        caption="Posições: o que mudou da carteira anterior para a consolidada"
        rows={rows}
        getRowKey={(row) => row.chave}
        density="dense"
        maxHeight={420}
        stickyFirstColumn
        emptyMessage="Nenhuma posição neste filtro."
        columns={[
          {
            key: 'ativo',
            header: 'Ativo',
            width: '16rem',
            render: (row) => (
              <span className="flex flex-col">
                <span>{row.nome}</span>
                {!row.identificado ? (
                  <span className="text-caption text-overdue">Sem identificação no cadastro</span>
                ) : null}
              </span>
            ),
          },
          { key: 'situacao', header: 'Situação', render: (row) => SITUATIONS[row.situacao] },
          {
            key: 'qtd0',
            header: 'Qtd. anterior',
            numeric: true,
            render: (row) => formatNumber(row.quantidade_anterior, 6),
          },
          {
            key: 'qtd1',
            header: 'Qtd. atual',
            numeric: true,
            render: (row) => formatNumber(row.quantidade, 6),
          },
          {
            key: 'pu0',
            header: 'PU anterior',
            numeric: true,
            render: (row) => formatNumber(row.preco_anterior, 8),
          },
          {
            key: 'pu1',
            header: 'PU atual',
            numeric: true,
            render: (row) => formatNumber(row.preco, 8),
          },
          {
            key: 'valor0',
            header: 'Valor anterior',
            numeric: true,
            render: (row) => formatCurrency(row.valor_anterior),
          },
          {
            key: 'valor1',
            header: 'Valor atual',
            numeric: true,
            render: (row) => formatCurrency(row.valor),
          },
          {
            key: 'efeitoq',
            header: 'Efeito quantidade',
            numeric: true,
            render: (row) => formatCurrency(row.efeito_quantidade),
          },
          {
            key: 'efeitop',
            header: 'Efeito preço',
            numeric: true,
            render: (row) => formatCurrency(row.efeito_preco),
          },
          {
            key: 'efeitoo',
            header: 'Efeito saldo',
            numeric: true,
            render: (row) => formatCurrency(row.efeito_outros),
          },
          {
            key: 'variacao',
            header: 'Variação',
            numeric: true,
            render: (row) => formatCurrency(row.variacao),
          },
          {
            key: 'peso',
            header: 'Peso no PL',
            numeric: true,
            render: (row) => formatPercent(row.peso, 2),
          },
        ]}
      />
    </div>
  );
}

function Composition({ statement }: { statement: DailyStatement }) {
  return (
    <DataTable
      caption="Composição da carteira por classe de ativo"
      rows={statement.composicao}
      getRowKey={(row) => row.bloco}
      density="dense"
      maxHeight="none"
      emptyMessage="Carteira sem ativos."
      columns={[
        { key: 'classe', header: 'Classe de ativo', render: (row) => row.rotulo },
        {
          key: 'valor',
          header: 'Valor',
          numeric: true,
          render: (row) => formatCurrency(row.valor),
        },
        {
          key: 'peso',
          header: 'Peso no PL',
          numeric: true,
          render: (row) => <WeightBar weight={row.peso} />,
        },
        {
          key: 'anterior',
          header: 'Peso anterior',
          numeric: true,
          render: (row) => formatPercent(row.peso_anterior, 2),
        },
      ]}
    />
  );
}

function Provisions({ statement }: { statement: DailyStatement }) {
  const provisions = statement.provisoes;
  return (
    <div className="flex flex-col gap-3">
      <FiguresBand
        figures={[
          { label: 'Provisões a crédito', value: formatCurrency(provisions.credito) },
          { label: 'Provisões a débito', value: formatCurrency(provisions.debito) },
          { label: 'Quantidade', value: formatNumber(provisions.quantidade) },
        ]}
      />
      <DataTable
        caption="Provisões da carteira"
        rows={provisions.itens.map((item, index) => ({ ...item, index }))}
        getRowKey={(row) => String(row.index)}
        density="dense"
        maxHeight={320}
        emptyMessage="A carteira não tem provisões."
        columns={[
          { key: 'codigo', header: 'Código', render: (row) => row.codigo },
          {
            key: 'sentido',
            header: 'Sentido',
            render: (row) =>
              row.sentido === 'C' ? 'Crédito' : row.sentido === 'D' ? 'Débito' : null,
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
    </div>
  );
}

/**
 * O demonstrativo da consolidação: a carteira do dia lida como uma conta que fecha. Em vez de uma
 * lista de números, o analista vê o balanço (ativos, caixa, passivos, PL e cota), a ponte do PL
 * (resultado e captação), a composição e, posição a posição, quanto veio de quantidade e quanto
 * de preço. Tudo vem pronto do motor; a tela só lê.
 */
export function ConsolidationStatement({
  statement,
  title = 'Demonstrativo da consolidação',
}: {
  statement: DailyStatement;
  title?: string;
}) {
  const [tab, setTab] = useState<Tab>('leitura');
  return (
    <PanelSection title={title}>
      <FilterChips
        label="Seções do demonstrativo"
        value={tab}
        onChange={setTab}
        options={[
          { id: 'leitura', label: 'Leitura do dia' },
          { id: 'balanco', label: 'Balanço' },
          { id: 'ponte', label: 'Ponte do PL' },
          { id: 'posicoes', label: 'Posições', count: statement.posicoes.length },
          { id: 'composicao', label: 'Composição' },
          { id: 'provisoes', label: 'Provisões', count: statement.provisoes.quantidade },
        ]}
      />
      {tab === 'leitura' ? <Reading statement={statement} /> : null}
      {tab === 'balanco' ? <Balance statement={statement} /> : null}
      {tab === 'ponte' ? <Bridge statement={statement} /> : null}
      {tab === 'posicoes' ? <Positions statement={statement} /> : null}
      {tab === 'composicao' ? <Composition statement={statement} /> : null}
      {tab === 'provisoes' ? <Provisions statement={statement} /> : null}
      <p className="text-caption text-ink-mute">Método do demonstrativo {statement.versao}.</p>
    </PanelSection>
  );
}
