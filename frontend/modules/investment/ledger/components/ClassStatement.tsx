'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { StatementEntry } from '../schemas/ledger.schemas';
import { getStatement } from '../services/ledger.service';
import { ENTRY_KIND_LABELS, label } from '../types/ledger.types';

const load = (classId: string) => getStatement(classId);

/** O efeito do lançamento no caixa do fundo: entra +, sai −. Sem perna de caixa, nada. */
const cashOf = (entry: StatementEntry): number | null => {
  const cash = entry.pernas.filter((leg) => leg.conta === 'caixa');
  return cash.length === 0 ? null : cash.reduce((sum, leg) => sum + leg.valor, 0);
};

/**
 * O histórico de movimentações da classe num mês: é o próprio livro de transações (pacote
 * taxas-provisoes-extrato). Só há o que foi registrado (boleta, evento, aplicação, resgate,
 * provisão, ajuste): nenhuma movimentação é deduzida da diferença entre duas carteiras.
 */
export function ClassStatement({ classId, month }: { classId: string; month: string }) {
  const remote = useRemote(classId, load);

  if (remote?.status === 'loading') return <LoadingSkeleton variant="table" rows={5} />;
  if (remote?.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  if (remote?.status !== 'ready') return null;

  const entries = remote.data
    .filter((entry) => entry.data_operacao.slice(0, 7) === month)
    .sort((a, b) => a.data_operacao.localeCompare(b.data_operacao));

  if (entries.length === 0) {
    return (
      <EmptyState title="Sem lançamentos neste mês">
        O livro desta classe não tem movimentação registrada em {month.slice(5)}/{month.slice(0, 4)}
        .
      </EmptyState>
    );
  }

  return (
    <DataTable
      caption="Movimentações do mês"
      rows={entries}
      getRowKey={(row) => row.id}
      density="dense"
      columns={[
        {
          key: 'data',
          header: 'Data',
          numeric: true,
          render: (row) => formatDate(row.data_operacao),
        },
        { key: 'tipo', header: 'Tipo', render: (row) => label(ENTRY_KIND_LABELS, row.tipo) },
        {
          key: 'descricao',
          header: 'Descrição',
          render: (row) => (
            <span className="flex flex-col">
              <span>{row.descricao}</span>
              {row.estornado_por ? (
                <span className="text-caption text-ink-mute">estornado</span>
              ) : null}
            </span>
          ),
        },
        {
          key: 'liquidacao',
          header: 'Liquidação',
          numeric: true,
          render: (row) => formatDate(row.data_liquidacao),
        },
        {
          key: 'valor',
          header: 'Caixa',
          numeric: true,
          render: (row) => {
            const cash = cashOf(row);
            return cash === null ? '—' : formatCurrency(cash);
          },
        },
      ]}
    />
  );
}
