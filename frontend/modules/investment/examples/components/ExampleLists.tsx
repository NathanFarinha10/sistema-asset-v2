'use client';

import { useRouter, useSearchParams } from 'next/navigation';

import { DataTable } from '@/shared/components/ui/DataTable';
import { ExampleBadge, Pill } from '@/shared/components/ui/Pill';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { entityHref } from '@/shared/config/navigation';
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
export function FundsListExample() {
  const router = useRouter();
  // A data da faixa viaja para a página da entidade.
  const context = parseUrlContext(useSearchParams());

  return (
    <section className="flex flex-col gap-3">
      <ExampleHeading title="Como a lista vai ficar" />
      <DataTable
        caption="Fundos de exemplo"
        rows={EXAMPLE_FUNDS}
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

/** Lista de ativos com dado de exemplo. */
export function AssetsListExample() {
  const router = useRouter();
  // A data da faixa viaja para a página da entidade.
  const context = parseUrlContext(useSearchParams());

  return (
    <section className="flex flex-col gap-3">
      <ExampleHeading title="Como a lista vai ficar" />
      <DataTable
        caption="Ativos de exemplo"
        rows={EXAMPLE_ASSETS}
        getRowKey={(row) => row.id}
        onRowClick={(row) => {
          if (findExampleEntity('ativo', row.id)) {
            router.push(withContext(entityHref({ entityType: 'ativo', id: row.id }), context));
          }
        }}
        columns={[
          { key: 'name', header: 'Ativo', render: (row) => row.name },
          { key: 'category', header: 'Categoria', render: (row) => row.category },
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
