import { DataTable } from '@/shared/components/ui/DataTable';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { PortfolioRead } from '../schemas/liquidity.schemas';
import { portfolioSourceLabel } from '../utils/liquidity';

export interface NotesSectionProps {
  portfolios: PortfolioRead[];
}

/** As carteiras que entraram na avaliação. */
export function NotesSection({ portfolios }: NotesSectionProps) {
  return (
    <section aria-label="Carteiras lidas" className="flex flex-col gap-2">
      <h4 className="text-heading-md text-ink-heading">Carteiras lidas</h4>
      <DataTable<PortfolioRead>
        caption="Carteiras que entraram na avaliação"
        rows={portfolios}
        getRowKey={(item) => item.carteira_id}
        maxHeight={280}
        emptyMessage="Nenhuma carteira lida."
        columns={[
          { key: 'classe', header: 'Subclasse', render: (item) => item.classe ?? null },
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
  );
}
