import { cn } from '@/shared/utils/cn';
import { formatPercent } from '@/shared/utils/format';
import { isNegativeNumber } from '@/shared/utils/negativeNumber';

import type { MonthlyRow } from '../schemas/performance.schemas';
import { MONTH_LABELS, buildMonthlyMatrix, type MatrixCell } from '../utils/performance';

function Cell({ cell }: { cell: MatrixCell | null }) {
  if (!cell) return <span className="text-ink-mute">—</span>;
  return (
    <span className="flex flex-col items-end">
      <span>
        {formatPercent(cell.retorno, 2, true)}
        {cell.firstPartial ? <sup aria-label="primeiro mês parcial">*</sup> : null}
        {cell.incomplete ? <sup aria-label="mês não fechado">†</sup> : null}
      </span>
      {cell.benchmark !== null ? (
        <span className="text-caption text-ink-mute">{formatPercent(cell.benchmark, 2, true)}</span>
      ) : null}
    </span>
  );
}

/** A lâmina: retorno de cada mês (e o do benchmark, abaixo), por ano, com o total do ano. */
export function MonthlyMatrix({ months }: { months: MonthlyRow[] }) {
  const rows = buildMonthlyMatrix(months);
  const hasFirst = months.some((month) => month.primeiro_mes_parcial);
  const hasOpen = months.some((month) => month.mes_incompleto);

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-auto rounded-lg border border-hairline bg-canvas shadow-level-1">
        <table className="w-full border-collapse text-body-tabular">
          <caption className="sr-only">
            Rentabilidade mensal da classe, com o benchmark do mês abaixo de cada retorno
          </caption>
          <thead className="bg-canvas-soft">
            <tr>
              <th scope="col" className="micro-cap px-3 py-2 text-left text-ink-mute">
                Ano
              </th>
              {MONTH_LABELS.map((label) => (
                <th
                  key={label}
                  scope="col"
                  className="micro-cap px-3 py-2 text-right text-ink-mute"
                >
                  {label}
                </th>
              ))}
              <th scope="col" className="micro-cap px-3 py-2 text-right text-ink-mute">
                No ano
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.year} className="border-t border-hairline">
                <th scope="row" className="tnum px-3 py-2 text-left font-medium text-ink">
                  {row.year}
                </th>
                {row.cells.map((cell, index) => (
                  <td
                    key={MONTH_LABELS[index]}
                    className={cn(
                      'tnum px-3 py-2 text-right',
                      cell && isNegativeNumber(formatPercent(cell.retorno, 2, true))
                        ? 'text-negative'
                        : 'text-ink'
                    )}
                  >
                    <Cell cell={cell} />
                  </td>
                ))}
                <td
                  className={cn(
                    'tnum px-3 py-2 text-right font-medium',
                    isNegativeNumber(formatPercent(row.yearReturn, 2, true))
                      ? 'text-negative'
                      : 'text-ink'
                  )}
                >
                  {formatPercent(row.yearReturn, 2, true)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hasFirst || hasOpen ? (
        <p className="text-caption text-ink-mute">
          {hasFirst ? '* primeiro mês: conta do primeiro dia da série. ' : null}
          {hasOpen ? '† mês ainda não fechado.' : null}
        </p>
      ) : null}
    </div>
  );
}
