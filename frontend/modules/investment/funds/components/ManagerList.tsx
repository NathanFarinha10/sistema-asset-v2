'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { entityHref } from '@/shared/config/navigation';
import { parseUrlContext, withContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatMillions, formatNumber } from '@/shared/utils/format';

import { getHouse } from '../services/funds.service';
import { largestManager } from '../utils/evolutionView';
import { signedPct } from '../utils/houseView';

import { AumEvolutionCard, useAumEvolution } from './AumEvolutionCard';
import { comparisonFigure, CompositionGrid, concentrationFigures } from './HousePanels';

const load = (key: string) => getHouse(new URLSearchParams(key));

/**
 * Operação › Gestão de Fundos › Gestoras: quanto cada gestora da casa administra na data
 * escolhida. Os números vêm prontos dos Big Numbers da casa (o mesmo cálculo do Dashboard
 * Geral); a tela só mostra. Aqui mora o que é contínuo e estratégico, não o movimento do dia:
 * crescimento e concentração por gestora, a evolução do AUM e a composição do AUM Total.
 * composition (a exposição por classe de ativo) e evolution (a mesma exposição ao longo do
 * tempo) são de outro módulo e entram pela casca.
 */
export function ManagerList({
  composition,
  evolution,
}: {
  composition?: ReactNode;
  evolution?: ReactNode;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  const remote = useRemote(query.toString(), load);
  const growth = useAumEvolution(null);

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
  const evolutionData = growth?.status === 'ready' ? growth.data : null;
  const twelveMonths = new Map(
    (evolutionData?.gestoras ?? []).map((g) => [g.chave, g.variacao_12_meses_pct])
  );
  const largest = largestManager(house.por_gestora);

  return (
    <section className="flex flex-col gap-4" aria-label="Gestoras">
      <FiguresBand
        figures={[
          { label: 'AUM Total', value: formatCurrency(house.aum_bruto) },
          { label: 'Gestoras', value: formatNumber(rows.length) },
          { label: 'Fundos', value: formatNumber(house.fundos) },
          {
            label: 'Maior gestora',
            value: largest ? `${formatNumber(largest.pct, 1)}%` : '—',
            context: largest?.name,
          },
          {
            label: 'Taxa de gestão média',
            value:
              house.receita_gestao.taxa_media_aa === null
                ? '—'
                : `${formatNumber(house.receita_gestao.taxa_media_aa, 2)}% a.a.`,
            context: `receita estimada ${formatMillions(house.receita_gestao.anual)} ao ano`,
          },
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
            {
              key: 'twelve',
              header: 'Em 12 meses',
              numeric: true,
              render: (row) => signedPct(twelveMonths.get(row.chave) ?? null),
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
      {/* O que é contínuo mora aqui; o Dashboard fica com o que se olha no dia. */}
      <h2 className="mt-2 text-heading-lg text-ink-heading">Evolução e crescimento</h2>
      <FiguresBand
        figures={[
          comparisonFigure('Year to Date', house.comparacao.fim_do_ano),
          comparisonFigure('Em 12 meses', house.comparacao.meses_12),
          ...concentrationFigures(house),
        ]}
      />
      <AumEvolutionCard evolution={evolutionData} byManager title="AUM por gestora" />
      {evolution}
      <h2 className="mt-2 text-heading-lg text-ink-heading">Composição do AUM Total</h2>
      <CompositionGrid h={house}>{composition}</CompositionGrid>
    </section>
  );
}
