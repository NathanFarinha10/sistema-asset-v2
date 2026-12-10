'use client';

import { useState, type ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';
import { EMPTY_VALUE } from '@/shared/utils/format';
import { isNegativeNumber } from '@/shared/utils/negativeNumber';
import { computeVirtualWindow } from '@/shared/utils/virtualWindow';

export interface DataTableColumn<Row> {
  key: string;
  header: string;
  /** Número, moeda, data, percentual e documento: alinhados à direita, com `tnum`. */
  numeric?: boolean;
  /** Largura da coluna; também a mínima: a tabela rola na horizontal em vez de espremê-la. */
  width?: string;
  render: (row: Row) => ReactNode;
  /** Valor do rodapé de totais, já calculado pelo motor. A tabela não soma. */
  total?: ReactNode;
}

export type TableDensity = 'dense' | 'comfortable';

export interface DataTableProps<Row> {
  columns: DataTableColumn<Row>[];
  rows: Row[];
  getRowKey: (row: Row) => string;
  onRowClick?: (row: Row) => void;
  selectedKey?: string;
  density?: TableDensity;
  /**
   * Altura máxima da área rolável; a página nunca rola por causa da tabela. Com 'none' a tabela
   * se estende enquanto houver linhas, sem rolagem vertical própria (a página rola), e desenha
   * todas elas: serve para a lista que se lê de cima a baixo (a carteira de um fundo).
   */
  maxHeight?: number | 'none';
  /**
   * Trava a primeira coluna à esquerda quando a tabela rola na horizontal, para a identificação
   * da linha (o nome do ativo) nunca sair da tela.
   */
  stickyFirstColumn?: boolean;
  emptyMessage?: ReactNode;
  caption?: string;
}

const ROW_HEIGHT: Record<TableDensity, number> = { dense: 36, comfortable: 44 };

// A primeira coluna travada: fundo opaco (o conteúdo passa por baixo) e um fio na borda direita.
const STICKY_HEAD =
  'sticky left-0 z-20 bg-canvas-soft shadow-[inset_-1px_0_0_var(--color-hairline)]';
const STICKY_CELL = 'sticky left-0 z-[1] bg-canvas shadow-[inset_-1px_0_0_var(--color-hairline)]';

// Abaixo disso a tabela desenha tudo; acima, só a janela visível.
const VIRTUALIZE_FROM = 200;

function renderCell(content: ReactNode): ReactNode {
  return content === null || content === undefined || content === '' ? (
    <span className="text-ink-mute">{EMPTY_VALUE}</span>
  ) : (
    content
  );
}

/** A lista-grade (DESIGN.md › Tabela de dados): densa, cabeçalho fixo, linha que abre a entidade. */
export function DataTable<Row>({
  columns,
  rows,
  getRowKey,
  onRowClick,
  selectedKey,
  density = 'dense',
  maxHeight = 560,
  stickyFirstColumn = false,
  emptyMessage = 'Nada para mostrar.',
  caption,
}: DataTableProps<Row>) {
  const [scrollTop, setScrollTop] = useState(0);
  const rowHeight = ROW_HEIGHT[density];
  const expanded = maxHeight === 'none';
  const virtualize = !expanded && rows.length > VIRTUALIZE_FROM;
  const range = virtualize
    ? computeVirtualWindow({
        scrollTop,
        viewportHeight: maxHeight,
        rowHeight,
        rowCount: rows.length,
      })
    : { start: 0, end: rows.length, offsetTop: 0, totalHeight: rows.length * rowHeight };
  const visibleRows = rows.slice(range.start, range.end);
  const bottomSpace = range.totalHeight - range.offsetTop - visibleRows.length * rowHeight;
  const hasTotals = columns.some((column) => column.total !== undefined);

  return (
    <div
      className={cn(
        'rounded-lg border border-hairline bg-canvas shadow-level-1',
        expanded ? 'overflow-x-auto' : 'overflow-auto'
      )}
      style={expanded ? undefined : { maxHeight }}
      onScroll={virtualize ? (event) => setScrollTop(event.currentTarget.scrollTop) : undefined}
    >
      <table className="w-full border-collapse text-body-tabular">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className="sticky top-0 z-10 bg-canvas-soft">
          <tr>
            {columns.map((column, index) => (
              <th
                key={column.key}
                scope="col"
                style={{ width: column.width, minWidth: column.width }}
                className={cn(
                  'micro-cap border-b border-hairline px-3 py-2 whitespace-nowrap text-ink-mute',
                  column.numeric ? 'text-right' : 'text-left',
                  stickyFirstColumn && index === 0 && STICKY_HEAD
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-10 text-center text-ink-mute">
                {emptyMessage}
              </td>
            </tr>
          ) : null}
          {range.offsetTop > 0 ? (
            <tr aria-hidden="true" style={{ height: range.offsetTop }} />
          ) : null}
          {visibleRows.map((row) => {
            const key = getRowKey(row);
            const selected = key === selectedKey;
            return (
              <tr
                key={key}
                style={{ height: rowHeight }}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key === 'Enter') onRowClick(row);
                      }
                    : undefined
                }
                tabIndex={onRowClick ? 0 : undefined}
                aria-selected={selected || undefined}
                className={cn(
                  'border-b border-hairline last:border-b-0',
                  onRowClick &&
                    'cursor-pointer hover:bg-primary-subdued/40 focus-visible:bg-primary-subdued/40',
                  selected && 'shadow-[inset_3px_0_0_var(--color-gold)]'
                )}
              >
                {columns.map((column, index) => {
                  const content = column.render(row);
                  return (
                    <td
                      key={column.key}
                      className={cn(
                        'px-3',
                        column.numeric && isNegativeNumber(content) ? 'text-negative' : 'text-ink',
                        column.numeric ? 'tnum text-right' : 'text-left',
                        stickyFirstColumn && index === 0 && STICKY_CELL
                      )}
                    >
                      {renderCell(content)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {bottomSpace > 0 ? <tr aria-hidden="true" style={{ height: bottomSpace }} /> : null}
        </tbody>
        {hasTotals && rows.length > 0 ? (
          <tfoot className="sticky bottom-0 bg-canvas-soft">
            <tr>
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(
                    'border-t border-hairline px-3 py-2 font-medium',
                    column.numeric && isNegativeNumber(column.total) ? 'text-negative' : 'text-ink',
                    column.numeric ? 'tnum text-right' : 'text-left'
                  )}
                >
                  {column.total ?? null}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
