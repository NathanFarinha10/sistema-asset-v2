import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { formatCurrency } from '@/shared/utils/format';

import type { Exposure, ExposureLine } from '../schemas/risk.schemas';
import { formatPct } from '../utils/risk';

import { Item } from './Item';
import { ShareBar } from './ShareBar';

export interface ExposureSectionProps {
  exposure: Exposure | null | undefined;
}

const columnsFor = (firstHeader: string): DataTableColumn<ExposureLine>[] => [
  { key: 'nome', header: firstHeader, render: (item) => item.nome },
  { key: 'valor', header: 'Valor', numeric: true, render: (item) => formatCurrency(item.valor) },
  { key: 'pct', header: '% do PL', numeric: true, render: (item) => formatPct(item.pct_pl) },
  {
    key: 'barra',
    header: 'Proporção',
    width: '160px',
    render: (item) => (
      <ShareBar pct={item.pct_pl} label={`${item.nome}: ${formatPct(item.pct_pl)} do PL`} />
    ),
  },
];

/** Exposição bruta, por segmento e por classe de ativo; a barra só desenha o que a tabela já diz. */
export function ExposureSection({ exposure }: ExposureSectionProps) {
  if (!exposure) return null;
  return (
    <section aria-label="Exposição" className="flex flex-col gap-3">
      <h4 className="text-heading-md text-ink-heading">Exposição</h4>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Item term="Exposição bruta">{formatCurrency(exposure.bruta)}</Item>
        <Item term="Bruta em % do PL">{formatPct(exposure.bruta_pct_pl)}</Item>
      </dl>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DataTable<ExposureLine>
          caption="Exposição por segmento em R$ e em % do PL"
          rows={exposure.por_segmento}
          getRowKey={(item) => item.segmento ?? item.nome}
          maxHeight={320}
          emptyMessage="Sem exposição por segmento."
          columns={columnsFor('Segmento')}
        />
        <DataTable<ExposureLine>
          caption="Exposição por classe de ativo em R$ e em % do PL"
          rows={exposure.por_classe_ativo}
          getRowKey={(item) => item.classe_ativo ?? item.nome}
          maxHeight={320}
          emptyMessage="Sem exposição por classe de ativo."
          columns={columnsFor('Classe de ativo')}
        />
      </div>
    </section>
  );
}
