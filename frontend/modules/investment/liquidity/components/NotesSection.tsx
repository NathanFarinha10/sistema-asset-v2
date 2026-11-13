import { DataTable } from '@/shared/components/ui/DataTable';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { LiquidityWarning, PortfolioRead } from '../schemas/liquidity.schemas';
import { portfolioSourceLabel } from '../utils/liquidity';

export interface NotesSectionProps {
  warnings: LiquidityWarning[];
  portfolios: PortfolioRead[];
}

/** Os avisos da avaliação e as carteiras que entraram nela. */
export function NotesSection({ warnings, portfolios }: NotesSectionProps) {
  return (
    <>
      {warnings.length > 0 ? (
        <section aria-label="Avisos da avaliação" className="flex flex-col gap-2">
          <h4 className="text-heading-md text-ink-heading">Avisos</h4>
          <ul className="flex flex-col gap-1 text-body-md text-ink">
            {warnings.map((warning, index) => (
              <li key={`${warning.tipo}|${index}`}>{warning.texto}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label="Carteiras lidas" className="flex flex-col gap-2">
        <h4 className="text-heading-md text-ink-heading">Carteiras lidas</h4>
        <DataTable<PortfolioRead>
          caption="Carteiras que entraram na avaliação"
          rows={portfolios}
          getRowKey={(item) => item.carteira_id}
          maxHeight={280}
          emptyMessage="Nenhuma carteira lida."
          columns={[
            { key: 'classe', header: 'Classe', render: (item) => item.classe ?? null },
            { key: 'data', header: 'Data', numeric: true, render: (item) => formatDate(item.data) },
            { key: 'fonte', header: 'Fonte', render: (item) => portfolioSourceLabel(item.fonte) },
            { key: 'pl', header: 'PL', numeric: true, render: (item) => formatCurrency(item.pl) },
            {
              key: 'cota',
              header: 'Cota',
              numeric: true,
              render: (item) => formatNumber(item.cota, 6),
            },
            {
              key: 'linhas',
              header: 'Linhas',
              numeric: true,
              render: (item) => formatNumber(item.linhas),
            },
          ]}
        />
      </section>
    </>
  );
}
