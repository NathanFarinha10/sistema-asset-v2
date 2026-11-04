'use client';

import { useRouter, useSearchParams } from 'next/navigation';

import { DataTable } from '@/shared/components/ui/DataTable';
import { ExampleBadge, Pill } from '@/shared/components/ui/Pill';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { DESKS, entityHref } from '@/shared/config/navigation';
import { parseUrlContext, withContext } from '@/shared/lib/urlContext';
import { formatCurrency, formatPercent } from '@/shared/utils/format';

import { EXAMPLE_ASSETS, EXAMPLE_FUNDS } from '../data/entities';
import { findExampleEntity } from '../utils/entities';

function ExampleHeading({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-2">
      <h2 className="text-heading-md text-ink-heading">{title}</h2>
      <ExampleBadge />
    </div>
  );
}

/** Lista de fundos com dado de exemplo. A linha abre a entidade, quando ela existe no rascunho. */
export function FundsListExample({ desk }: { desk: string | null }) {
  const router = useRouter();
  // A data e a mesa da faixa viajam para a página da entidade.
  const context = parseUrlContext(useSearchParams());
  const rows = desk
    ? EXAMPLE_FUNDS.filter((fund) => fund.id === 'fundo-exemplo-fim')
    : EXAMPLE_FUNDS;

  return (
    <section className="flex flex-col gap-3">
      <ExampleHeading title="Como a lista vai ficar" />
      <DataTable
        caption="Fundos de exemplo"
        rows={rows}
        getRowKey={(row) => row.id}
        onRowClick={(row) => {
          if (findExampleEntity('fundo', row.id)) {
            router.push(withContext(entityHref({ entityType: 'fundo', id: row.id }), context));
          }
        }}
        columns={[
          { key: 'name', header: 'Fundo', render: (row) => row.name },
          { key: 'category', header: 'Categoria', render: (row) => <Pill>{row.category}</Pill> },
          {
            key: 'netAssets',
            header: 'PL',
            numeric: true,
            render: (row) => formatCurrency(row.netAssets),
          },
          {
            key: 'month',
            header: 'Retorno no mês',
            numeric: true,
            render: (row) => formatPercent(row.quotaReturnMonth, 2, true),
          },
          { key: 'status', header: 'Estado', render: (row) => <StatusSeal status={row.status} /> },
        ]}
      />
    </section>
  );
}

/** Lista de ativos com dado de exemplo, filtrada pela mesa escolhida na faixa. */
export function AssetsListExample({ desk }: { desk: string | null }) {
  const router = useRouter();
  // A data e a mesa da faixa viajam para a página da entidade.
  const context = parseUrlContext(useSearchParams());
  const rows = desk ? EXAMPLE_ASSETS.filter((asset) => asset.desk === desk) : EXAMPLE_ASSETS;
  const deskLabel = (id: string) => DESKS.find((item) => item.id === id)?.label ?? id;

  return (
    <section className="flex flex-col gap-3">
      <ExampleHeading title="Como a lista vai ficar" />
      <DataTable
        caption="Ativos de exemplo"
        rows={rows}
        getRowKey={(row) => row.id}
        emptyMessage="Nenhum ativo de exemplo nesta mesa; troque a mesa no topo."
        onRowClick={(row) => {
          if (findExampleEntity('ativo', row.id)) {
            router.push(withContext(entityHref({ entityType: 'ativo', id: row.id }), context));
          }
        }}
        columns={[
          { key: 'name', header: 'Ativo', render: (row) => row.name },
          { key: 'category', header: 'Categoria', render: (row) => row.category },
          { key: 'desk', header: 'Mesa', render: (row) => <Pill>{deskLabel(row.desk)}</Pill> },
          { key: 'issuer', header: 'Emissor', render: (row) => row.issuer },
          {
            key: 'value',
            header: 'Valor',
            numeric: true,
            render: (row) => formatCurrency(row.value),
          },
          { key: 'status', header: 'Estado', render: (row) => <StatusSeal status={row.status} /> },
        ]}
      />
    </section>
  );
}
