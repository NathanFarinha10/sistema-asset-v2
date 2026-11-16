import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { cn } from '@/shared/utils/cn';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { PriceAsset } from '../schemas/prices.schemas';
import {
  categoryLabel,
  formatPoints,
  formatPrice,
  hasMark,
  portfoliosTitle,
  sourceLabel,
  TABLE_HINT,
} from '../utils/prices';

import { MarkList } from './MarkBadge';

export interface PricesTableProps {
  assets: PriceAsset[];
  onOpen: (instrumentId: string) => void;
}

/** Um ativo por linha, na ordem da API; o filtro faz o trabalho de achar quem pede atenção. */
export function PricesTable({ assets, onOpen }: PricesTableProps) {
  return (
    <div className="flex flex-col gap-2">
      <DataTable<PriceAsset>
        caption="Preço de cada ativo da carteira"
        rows={assets}
        getRowKey={(row) => row.instrumento_id}
        onRowClick={(row) => onOpen(row.instrumento_id)}
        emptyMessage="Nenhum ativo com esta marca."
        maxHeight={620}
        columns={[
          {
            key: 'ativo',
            header: 'Ativo',
            render: (row) => (
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{row.nome}</span>
                {row.fundo_da_casa ? <Pill tone="neutral">fundo da casa</Pill> : null}
              </span>
            ),
          },
          { key: 'categoria', header: 'Categoria', render: (row) => categoryLabel(row.categoria) },
          {
            key: 'preco',
            header: 'Preço',
            numeric: true,
            render: (row) => formatPrice(row.preco),
          },
          { key: 'fonte', header: 'Fonte', render: (row) => sourceLabel(row.fonte) },
          {
            key: 'data',
            header: 'Data',
            numeric: true,
            render: (row) => formatDate(row.data),
          },
          {
            key: 'idade',
            header: 'Idade (dias)',
            numeric: true,
            render: (row) => formatNumber(row.idade_dias),
          },
          {
            key: 'anterior',
            header: 'Preço anterior',
            numeric: true,
            render: (row) => (
              <span
                title={
                  row.preco_anterior === null
                    ? undefined
                    : `${sourceLabel(row.fonte_anterior)} em ${formatDate(row.data_anterior)}`
                }
              >
                {formatPrice(row.preco_anterior)}
              </span>
            ),
          },
          {
            key: 'variacao',
            header: 'Variação',
            numeric: true,
            render: (row) => (
              <span className={cn(hasMark(row, 'fora_do_padrao') && 'font-medium text-overdue')}>
                {formatPoints(row.variacao_pct)}
              </span>
            ),
          },
          { key: 'marcas', header: 'Marcas', render: (row) => <MarkList marks={row.marcas} /> },
          {
            key: 'carteiras',
            header: 'Carteiras',
            numeric: true,
            render: (row) => (
              <span title={portfoliosTitle(row.carteiras)}>
                {formatNumber(row.carteiras.length)}
              </span>
            ),
          },
          {
            key: 'valor',
            header: 'Valor nas carteiras',
            numeric: true,
            render: (row) => formatCurrency(row.valor_nas_carteiras),
          },
        ]}
      />
      <p className="text-caption text-ink-mute">{TABLE_HINT}</p>
    </div>
  );
}
