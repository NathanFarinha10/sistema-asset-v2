'use client';

import { useState, type ReactNode } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { ProvisionStatus } from '../schemas/funds.schemas';
import { getProvisions, saveProvisionAlias } from '../services/funds.service';
import { COMPARISON_LABELS, type ComparisonFilter } from '../utils/portfolioTools';
import { aliasOf, filterProvisionLines, PROVISION_FILTER_LABELS } from '../utils/provisionTools';

import { deltaCell } from './deltaCell';
import { ToolHeader } from './FundPortfolioTools';
import { ProvisionAliasEditor } from './ProvisionAliasEditor';

const loadProvisions = (key: string) => {
  const [fundId, positionId] = key.split('|');
  return getProvisions(fundId, positionId);
};

const DIRECTION_LABELS: Record<string, string> = { C: 'A receber', D: 'A pagar' };

const money = (value: number | null) => (value === null ? '—' : formatCurrency(value));

/** A etiqueta da situação; sem carteira anterior não há situação a dizer. */
function statusPill(status: ProvisionStatus | null): ReactNode {
  if (status === null) return '—';
  return <Pill tone={status === 'igual' ? 'neutral' : 'gold'}>{COMPARISON_LABELS[status]}</Pill>;
}

/**
 * As provisões da carteira contra as da anterior da mesma subclasse, por código e linha a linha. O
 * que sumiu não é dito pagamento: é só a diferença entre duas carteiras. Quem pode editar o
 * cadastro dá ao código a identificação que o analista lê (o código tem outro significado em cada
 * administrador), e ele vale para o fundo em todas as datas.
 */
export function ProvisionsPanel({
  fundId,
  positionId,
  dateControl,
  canEditAlias = false,
}: {
  fundId: string;
  positionId: string;
  dateControl: ReactNode;
  /** Dar, trocar e limpar a identificação do código (`editar_cadastro`). */
  canEditAlias?: boolean;
}) {
  const remote = useRemote(`${fundId}|${positionId}`, loadProvisions);
  const [filter, setFilter] = useState<ComparisonFilter>('mudou');
  // O que acabou de ser salvo: aparece na hora, sem recarregar a carteira.
  const [saved, setSaved] = useState<Record<string, string | null>>({});
  const header = <ToolHeader title="Provisões" dateControl={dateControl} />;

  if (remote?.status === 'loading') {
    return (
      <section className="flex flex-col gap-4">
        {header}
        <LoadingSkeleton variant="table" rows={5} />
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
  const { anterior, totais, quantidades: q, por_codigo: groups, linhas: lines } = remote.data;

  if (lines.length === 0) {
    return (
      <section className="flex flex-col gap-4">
        {header}
        <EmptyState title="A carteira não traz provisões">
          A memória de cálculo não tem provisões; só o XML do administrador.
        </EmptyState>
      </section>
    );
  }

  const saveAlias = async (code: string, alias: string) => {
    const now = await saveProvisionAlias(fundId, code, alias);
    setSaved((current) => ({ ...current, [code]: now }));
  };
  const aliasCell = (code: string | null, fromApi: string | null) => (
    <ProvisionAliasEditor
      code={code}
      alias={aliasOf(code, fromApi, saved)}
      canEdit={canEditAlias}
      onSave={saveAlias}
    />
  );
  const codeCell = (code: string | null) => <span className="tnum">{code ?? '—'}</span>;
  const directionCell = (direction: string | null) =>
    direction ? (DIRECTION_LABELS[direction] ?? direction) : '—';

  const rows = filterProvisionLines(lines, filter);

  return (
    <section className="flex flex-col gap-4">
      {header}
      {anterior ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-body-md text-ink-secondary">
          <span>
            Comparativo com a carteira de <span className="tnum">{formatDate(anterior.data)}</span>
          </span>
          <span className="rounded-full bg-canvas-cream px-3 py-1 text-ink">
            Variação a pagar:{' '}
            <span className="tnum font-medium text-ink-heading">
              {money(totais.a_pagar.variacao)}
            </span>
          </span>
          <span className="rounded-full bg-canvas-cream px-3 py-1 text-ink">
            Variação a receber:{' '}
            <span className="tnum font-medium text-ink-heading">
              {money(totais.a_receber.variacao)}
            </span>
          </span>
        </p>
      ) : (
        <p className="text-body-md text-ink-mute">
          Esta subclasse não tem carteira anterior para comparar.
        </p>
      )}

      <DataTable
        caption="Provisões por código"
        rows={groups}
        getRowKey={(row) => row.chave}
        density="dense"
        maxHeight="none"
        columns={[
          { key: 'codigo', header: 'Código', render: (row) => codeCell(row.codigo) },
          {
            key: 'apelido',
            header: 'Identificação',
            width: '16rem',
            render: (row) => aliasCell(row.codigo, row.apelido),
          },
          { key: 'sentido', header: 'Sentido', render: (row) => directionCell(row.sentido) },
          { key: 'situacao', header: 'Situação', render: (row) => statusPill(row.situacao) },
          {
            key: 'quantidade',
            header: 'Linhas',
            numeric: true,
            render: (row) => formatNumber(row.quantidade),
          },
          {
            key: 'total_anterior',
            header: 'Total anterior',
            numeric: true,
            render: (row) => money(row.total_anterior),
          },
          {
            key: 'total',
            header: 'Total',
            numeric: true,
            render: (row) => formatCurrency(row.total),
          },
          {
            key: 'variacao',
            header: 'Variação',
            numeric: true,
            render: (row) =>
              deltaCell(
                row.variacao === null ? null : formatCurrency(row.variacao),
                row.variacao_pct
              ),
          },
        ]}
      />

      {anterior ? (
        <FilterChips<ComparisonFilter>
          label="Filtrar as provisões"
          value={filter}
          onChange={setFilter}
          options={[
            {
              id: 'mudou',
              label: PROVISION_FILTER_LABELS.mudou,
              count: q.entrou + q.saiu + q.alterado,
            },
            { id: 'entrou', label: PROVISION_FILTER_LABELS.entrou, count: q.entrou },
            { id: 'saiu', label: PROVISION_FILTER_LABELS.saiu, count: q.saiu },
            { id: 'alterado', label: PROVISION_FILTER_LABELS.alterado, count: q.alterado },
            { id: 'todos', label: PROVISION_FILTER_LABELS.todos, count: lines.length },
          ]}
        />
      ) : null}
      {rows.length === 0 ? (
        <EmptyState title="Nada nesta visão">
          Troque o filtro para ver as outras provisões.
        </EmptyState>
      ) : (
        <DataTable
          caption="Provisões da carteira"
          rows={rows}
          getRowKey={(row) => row.chave}
          density="dense"
          maxHeight="none"
          columns={[
            { key: 'codigo', header: 'Código', render: (row) => codeCell(row.codigo) },
            {
              key: 'apelido',
              header: 'Identificação',
              width: '16rem',
              render: (row) => aliasCell(row.codigo, row.apelido),
            },
            { key: 'sentido', header: 'Sentido', render: (row) => directionCell(row.sentido) },
            { key: 'situacao', header: 'Situação', render: (row) => statusPill(row.situacao) },
            {
              key: 'data',
              header: 'Vencimento',
              numeric: true,
              render: (row) => (row.data ? formatDate(row.data) : '—'),
            },
            {
              key: 'valor_anterior',
              header: 'Valor anterior',
              numeric: true,
              render: (row) => money(row.valor_anterior),
            },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => money(row.valor),
            },
            {
              key: 'variacao',
              header: 'Variação',
              numeric: true,
              render: (row) =>
                deltaCell(
                  row.variacao === null ? null : formatCurrency(row.variacao),
                  row.variacao_pct
                ),
            },
          ]}
        />
      )}
    </section>
  );
}
