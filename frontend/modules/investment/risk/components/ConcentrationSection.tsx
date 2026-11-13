import { DataTable } from '@/shared/components/ui/DataTable';
import { formatCurrency, formatNumber } from '@/shared/utils/format';

import type { Concentration, TopIssuer } from '../schemas/risk.schemas';
import { formatIndex, formatPct } from '../utils/risk';

import { Item } from './Item';

export interface ConcentrationSectionProps {
  concentration: Concentration | null | undefined;
}

/** Quanto do PL está nos maiores emissores; o HHI é o índice de Herfindahl, de 0 a 1. */
export function ConcentrationSection({ concentration }: ConcentrationSectionProps) {
  if (!concentration) return null;
  const without = concentration.sem_emissor;
  const withoutCount = without?.quantidade ?? 0;
  return (
    <section aria-label="Concentração" className="flex flex-col gap-3">
      <h4 className="text-heading-md text-ink-heading">Concentração</h4>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Item term="HHI por emissor">{formatIndex(concentration.hhi_emissor)}</Item>
        <Item term="Emissores efetivos">{formatIndex(concentration.emissores_efetivos, 1)}</Item>
        <Item term="Maior emissor">{formatPct(concentration.maior_emissor_pct)} do PL</Item>
        <Item term="Top 5">{formatPct(concentration.top5_pct)} do PL</Item>
        <Item term="Top 10">{formatPct(concentration.top10_pct)} do PL</Item>
        <Item term="HHI por segmento">{formatIndex(concentration.hhi_segmento)}</Item>
        <Item term="HHI por indexador">{formatIndex(concentration.hhi_indexador)}</Item>
      </dl>
      <DataTable<TopIssuer>
        caption="Maiores emissores em R$ e em % do PL"
        rows={concentration.maiores_emissores}
        getRowKey={(item) => item.nome}
        maxHeight={320}
        emptyMessage="Nenhum emissor identificado."
        columns={[
          { key: 'nome', header: 'Emissor', render: (item) => item.nome },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (item) => formatCurrency(item.valor),
          },
          {
            key: 'pct',
            header: '% do PL',
            numeric: true,
            render: (item) => formatPct(item.pct_pl),
          },
        ]}
      />
      {withoutCount > 0 ? (
        <p className="tnum text-caption text-ink-mute">
          Sem emissor: {formatNumber(withoutCount)} ativos, {formatCurrency(without?.valor)}.
        </p>
      ) : null}
    </section>
  );
}
