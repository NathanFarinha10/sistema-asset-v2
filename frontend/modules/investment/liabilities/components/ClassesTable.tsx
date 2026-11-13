'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { ClassSummary } from '../schemas/liabilities.schemas';
import {
  coverageChip,
  formatHhi,
  formatPct,
  formatQuota,
  formatShares,
  isEmptyClass,
  sortClasses,
} from '../utils/liabilities';

import { ToneBadge } from './ToneBadge';

export interface ClassesTableProps {
  classes: ClassSummary[];
  selectedId: string;
  onSelect: (classId: string | null) => void;
}

/** Uma linha por classe; a linha aberta mostra o detalhe abaixo. */
export function ClassesTable({ classes, selectedId, onSelect }: ClassesTableProps) {
  const rows = sortClasses(classes);

  return (
    <DataTable<ClassSummary>
      caption="Classes de cotas com a posição dos cotistas derivada das movimentações lançadas"
      rows={rows}
      getRowKey={(row) => row.classe_id}
      selectedKey={selectedId}
      onRowClick={(row) => onSelect(row.classe_id === selectedId ? null : row.classe_id)}
      emptyMessage="Nenhuma classe cadastrada."
      columns={[
        {
          key: 'classe',
          header: 'Fundo › classe',
          render: (row) => (
            <span className="flex flex-col">
              <span>
                {row.fundo} › {row.classe}
              </span>
              {isEmptyClass(row) ? (
                <span className="text-caption text-ink-mute">
                  cadastre o papel de cotista em Cadastro › Pessoas
                </span>
              ) : null}
            </span>
          ),
        },
        {
          key: 'carteira',
          header: 'Carteira de',
          numeric: true,
          render: (row) => (row.carteira ? formatDate(row.carteira.data) : null),
        },
        {
          key: 'cotas_carteira',
          header: 'Cotas da carteira',
          numeric: true,
          render: (row) => (row.carteira ? formatShares(row.carteira.cotas) : null),
        },
        {
          key: 'cota',
          header: 'Cota',
          numeric: true,
          render: (row) => (row.carteira ? formatQuota(row.carteira.cota) : null),
        },
        {
          key: 'pl',
          header: 'PL',
          numeric: true,
          render: (row) => (row.carteira ? formatCurrency(row.carteira.pl) : null),
        },
        {
          key: 'cotistas',
          header: 'Cotistas com posição',
          numeric: true,
          render: (row) => {
            if (isEmptyClass(row)) return null;
            const withRole = formatNumber(row.cotistas_com_papel);
            return `${formatNumber(row.cotistas_com_posicao)} (${withRole} com papel)`;
          },
        },
        {
          key: 'lancadas',
          header: 'Cotas lançadas',
          numeric: true,
          render: (row) =>
            row.movimentacoes > 0 ? (
              <span className="inline-flex items-center gap-2">
                {formatShares(row.cotas_lancadas)}
                <StatusSeal status="manual" compact />
              </span>
            ) : null,
        },
        {
          key: 'cobertura',
          header: 'Cobertura',
          numeric: true,
          render: (row) => {
            if (isEmptyClass(row)) return null;
            const chip = coverageChip(row);
            return (
              <span className="inline-flex flex-wrap items-center justify-end gap-2">
                {row.carteira ? formatPct(row.cobertura_pct) : null}
                {chip ? <ToneBadge tone={chip.tone}>{chip.label}</ToneBadge> : null}
              </span>
            );
          },
        },
        {
          key: 'maior',
          header: 'Maior cotista',
          numeric: true,
          render: (row) => (row.movimentacoes > 0 ? formatPct(row.maior_pct) : null),
        },
        {
          key: 'top5',
          header: '5 maiores',
          numeric: true,
          render: (row) => (row.movimentacoes > 0 ? formatPct(row.top5_pct) : null),
        },
        {
          key: 'hhi',
          header: 'HHI',
          numeric: true,
          render: (row) => (row.movimentacoes > 0 ? formatHhi(row.hhi) : null),
        },
        {
          key: 'movimentacoes',
          header: 'Movimentações',
          numeric: true,
          render: (row) => (isEmptyClass(row) ? null : formatNumber(row.movimentacoes)),
        },
      ]}
    />
  );
}
