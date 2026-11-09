'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { CATEGORY_LABELS, vocabularyLabel } from '@/shared/config/instruments';
import { DESKS, entityHref } from '@/shared/config/navigation';
import { parseUrlContext, withContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { listAssets } from '../services/assets.service';

const loadList = (key: string) => listAssets(new URLSearchParams(key));
const deskLabel = (id: string | null) => DESKS.find((desk) => desk.id === id)?.label ?? id ?? '—';

/**
 * Operação › Ativos: o que os fundos têm, por ativo, somando a última carteira de cada classe.
 * Respeita a mesa escolhida na faixa da seção. A linha abre a página do ativo.
 */
export function AssetList() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const search = (params.get('busca') ?? '').trim().slice(0, 120);

  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  if (context.desk) query.set('mesa', context.desk);
  if (search) query.set('busca', search);
  const remote = useRemote(query.toString(), loadList);

  const setSearch = (value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value.trim()) next.set('busca', value.trim());
    else next.delete('busca');
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, {
      scroll: false,
    });
  };

  const data = remote?.status === 'ready' ? remote.data : null;

  return (
    <section className="flex flex-col gap-4" aria-label="Ativos">
      <SearchBox
        key={search}
        initial={search}
        onSubmit={setSearch}
        hint="Parte do nome, com ou sem acento"
        placeholder="Ex.: RECD11, Golden Laghetto"
      />
      {context.desk ? (
        <p className="text-body-md text-ink-secondary">
          Só os ativos da mesa <strong className="font-medium">{deskLabel(context.desk)}</strong>.
        </p>
      ) : null}
      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={8} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {data ? (
        data.ativos.length === 0 ? (
          <EmptyState title="Nenhum ativo">Mude a busca, a mesa ou a data.</EmptyState>
        ) : (
          <>
            <DataTable
              caption="Ativos detidos pelos fundos"
              rows={data.ativos}
              getRowKey={(row) => row.id}
              onRowClick={(row) =>
                router.push(withContext(entityHref({ entityType: 'ativo', id: row.id }), context))
              }
              columns={[
                {
                  key: 'ativo',
                  header: 'Ativo',
                  render: (row) => (
                    <span className="flex flex-col">
                      <span>{row.nome ?? row.id}</span>
                      <span className="text-caption text-ink-mute">
                        {row.categoria ? vocabularyLabel(CATEGORY_LABELS, row.categoria) : '—'}
                      </span>
                    </span>
                  ),
                },
                {
                  key: 'classe',
                  header: 'Classe de ativo',
                  render: (row) =>
                    row.classe_de_ativo ? (
                      <span className="flex flex-col">
                        <span>{row.classe_de_ativo}</span>
                        {row.subclasse ? (
                          <span className="text-caption text-ink-mute">{row.subclasse}</span>
                        ) : null}
                      </span>
                    ) : (
                      <span className="text-overdue">Sem classe de ativo</span>
                    ),
                },
                {
                  key: 'mesa',
                  header: 'Mesa',
                  // A mesa é da posição: o mesmo ativo pode ser de mesas diferentes por fundo.
                  render: (row) => (row.mesas.length > 0 ? row.mesas.join(' · ') : '—'),
                },
                {
                  key: 'valor',
                  header: 'Valor',
                  numeric: true,
                  render: (row) => formatCurrency(row.valor),
                },
                {
                  key: 'fundos',
                  header: 'Fundos',
                  numeric: true,
                  render: (row) => (
                    <span className="inline-flex items-center gap-2">
                      {formatNumber(row.fundos)}
                      {row.tem_intra_fundo ? <Pill>intra-fundo</Pill> : null}
                    </span>
                  ),
                },
                {
                  key: 'carteira',
                  header: 'Carteiras',
                  numeric: true,
                  render: (row) =>
                    row.carteira_mais_antiga === row.carteira_mais_nova
                      ? formatDate(row.carteira_mais_nova)
                      : `${formatDate(row.carteira_mais_antiga)} a ${formatDate(row.carteira_mais_nova)}`,
                },
              ]}
            />
            <p className="tnum text-body-md text-ink-secondary">
              {formatNumber(data.ativos.length)} ativos, cada um somando a última carteira de cada
              classe até {formatDate(data.data)}.
            </p>
            {data.sem_cadastro.linhas > 0 ? (
              <p className="rounded-md bg-overdue-subdued px-4 py-3 text-body-md text-overdue">
                {formatNumber(data.sem_cadastro.linhas)} linha(s) de{' '}
                {formatNumber(data.sem_cadastro.carteiras)} carteira(s), somando{' '}
                {formatCurrency(data.sem_cadastro.valor)}, ainda não têm instrumento no cadastro e
                não aparecem aqui.{' '}
                <Link href="/atividades/pendencias" className="underline underline-offset-2">
                  Ver pendências de dados
                </Link>
                .
              </p>
            ) : null}
          </>
        )
      ) : null}
    </section>
  );
}
