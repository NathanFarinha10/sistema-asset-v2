'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { entityHref } from '@/shared/config/navigation';
import { parseUrlContext, withContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatNumber } from '@/shared/utils/format';

import { getHouse } from '../services/funds.service';

import { CompositionGrid } from './HousePanels';

const load = (key: string) => getHouse(new URLSearchParams(key));

/**
 * Operação › Gestão de Fundos › Gestoras: quanto cada gestora da casa administra na data
 * escolhida. Os números vêm prontos dos Big Numbers da casa (o mesmo cálculo do Dashboard
 * Geral); a tela só mostra. Abaixo da lista, a composição do AUM Total; composition traz a exposição\n * por classe de ativo, que é de outro módulo e entra pela casca.
 */
export function ManagerList({ composition }: { composition?: ReactNode }) {
  const router = useRouter();
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  const remote = useRemote(query.toString(), load);

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={4} />;
  const house = remote.data;
  if (!house) {
    return (
      <EmptyState title="Sem carteiras ainda">
        As gestoras aparecem quando houver carteira publicada.
      </EmptyState>
    );
  }

  const share = new Map(house.por_gestora.map((bucket) => [bucket.chave, bucket.pct]));
  const unknown = house.por_gestora.find((bucket) => bucket.chave === 'nao_informada');
  const rows = [...house.gestoras].sort((a, b) => b.aum - a.aum);

  return (
    <section className="flex flex-col gap-4" aria-label="Gestoras">
      <FiguresBand
        figures={[
          { label: 'AUM Total', value: formatCurrency(house.aum_bruto) },
          { label: 'Gestoras', value: formatNumber(rows.length) },
          { label: 'Fundos', value: formatNumber(house.fundos) },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState title="Nenhuma gestora no cadastro dos fundos">
          Informe a gestora na ficha de cada fundo, em Cadastro.
        </EmptyState>
      ) : (
        <DataTable
          caption="Gestoras da casa"
          rows={rows}
          getRowKey={(row) => row.chave}
          onRowClick={(row) =>
            router.push(withContext(entityHref({ entityType: 'gestora', id: row.chave }), context))
          }
          columns={[
            {
              key: 'gestora',
              header: 'Gestora',
              render: (row) => (
                <span className="flex flex-col">
                  <span>{row.nome}</span>
                  {row.por_nome.length > 1 ? (
                    <span className="text-caption text-ink-mute">
                      Também aparece como {row.por_nome.join(', ')}
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'cnpj',
              header: 'CNPJ',
              render: (row) => (
                <span className="tnum">{formatCnpj(row.cnpj) ?? 'Sem CNPJ no cadastro'}</span>
              ),
            },
            {
              key: 'fundos',
              header: 'Fundos',
              numeric: true,
              render: (row) => formatNumber(row.fundos),
            },
            {
              key: 'aum',
              header: 'AUM',
              numeric: true,
              render: (row) => formatCurrency(row.aum),
            },
            {
              key: 'pct',
              header: '% do AUM Total',
              numeric: true,
              render: (row) => `${formatNumber(share.get(row.chave) ?? null, 1)}%`,
            },
          ]}
        />
      )}
      {unknown ? (
        <p className="tnum text-body-md text-ink-secondary">
          {formatCurrency(unknown.valor)} ({formatNumber(unknown.pct, 1)}%) em fundos sem gestora no
          cadastro.
        </p>
      ) : null}
      {/* O que é contínuo (composição do AUM) mora aqui; o Dashboard fica com o que se olha no dia. */}
      <h2 className="mt-2 text-heading-lg text-ink-heading">Composição do AUM Total</h2>
      <CompositionGrid h={house}>{composition}</CompositionGrid>
    </section>
  );
}
