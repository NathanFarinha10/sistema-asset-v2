'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatNumber } from '@/shared/utils/format';

import { listManagers } from '../services/manager.service';
import { CATEGORY_LABELS, STATUS_LABELS, label } from '../utils/managerLabels';
import {
  parseManagerListState,
  withManagerListState,
  type ManagerListState,
} from '../utils/managerQuery';

import { ManagerDetailPanel } from './ManagerDetailPanel';

/** A chave é a versão: escrever muda a versão e recarrega. São poucas gestoras: a lista vem inteira. */
const loadList = () => listManagers(new URLSearchParams());

/** O PL de cada gestora, pelo CNPJ (só dígitos), como a casca o traz da visão da casa. */
export interface ManagerAum {
  /** Ainda carregando: a coluna mostra "…" em vez de "—". */
  loading: boolean;
  byCnpj: Readonly<Record<string, number>>;
}

export interface ManagerCatalogProps {
  /** Editar a ficha, os responsáveis e os documentos (`editar_cadastro`). */
  canEdit: boolean;
  /**
   * O PL de cada gestora. O Cadastro não calcula posição: o número vem da visão da casa, que a
   * casca (`app/`) junta, e a tela só mostra (ADR 0008).
   */
  aum?: ManagerAum;
}

/**
 * Cadastro › Gestoras: as gestoras dos fundos internos do grupo, com a categoria na CVM, o
 * diretor de gestão, quantos fundos gerem e o PL. São sempre poucas: a lista não tem busca nem
 * filtro, nem coluna de pendência ou de código (pedidos de 27/11/2026); o detalhe fica na ficha.
 * A gestora nasce e se renomeia em Gestão › Organização; aqui vive o cadastro dela.
 */
export function ManagerCatalog({ canEdit, aum }: ManagerCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseManagerListState(params);
  const [version, setVersion] = useState(0);
  const remote = useRemote(`lista#${version}`, loadList);

  const go = (change: Partial<ManagerListState>) => {
    const next = withManagerListState(new URLSearchParams(params.toString()), change);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const reload = () => setVersion((v) => v + 1);

  const data = remote?.status === 'ready' ? remote.data : null;
  const open = data?.gestoras.find((row) => row.id === state.openId);

  return (
    <section className="flex flex-col gap-4" aria-label="Gestoras">
      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={3} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {data ? (
        data.gestoras.length === 0 ? (
          <EmptyState title="Nenhuma gestora cadastrada">
            As gestoras do grupo são criadas em Gestão › Organização e aparecem aqui.
          </EmptyState>
        ) : (
          <DataTable
            caption="Gestoras do grupo"
            rows={data.gestoras}
            getRowKey={(row) => row.id}
            selectedKey={state.openId ?? undefined}
            onRowClick={(row) => go({ openId: row.id })}
            columns={[
              {
                key: 'nome',
                header: 'Gestora',
                render: (row) => (
                  <span className="flex flex-col py-1">
                    <span>{row.nome}</span>
                    {row.razao_social ? (
                      <span className="text-caption text-ink-mute">{row.razao_social}</span>
                    ) : null}
                  </span>
                ),
              },
              {
                key: 'cnpj',
                header: 'CNPJ',
                numeric: true,
                render: (row) => formatCnpj(row.cnpj),
              },
              {
                key: 'categoria',
                header: 'Categoria na CVM',
                render: (row) =>
                  row.categoria_cvm ? label(CATEGORY_LABELS, row.categoria_cvm) : null,
              },
              {
                key: 'diretor',
                header: 'Diretor de gestão',
                render: (row) => row.diretor_gestao,
              },
              {
                key: 'fundos',
                header: 'Fundos',
                numeric: true,
                render: (row) => formatNumber(row.fundos),
              },
              {
                key: 'pl',
                header: 'PL',
                numeric: true,
                render: (row) => {
                  const value = row.cnpj ? aum?.byCnpj[row.cnpj] : undefined;
                  if (value !== undefined) return formatCurrency(value);
                  return aum?.loading ? '…' : null;
                },
              },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) => label(STATUS_LABELS, row.situacao),
              },
            ]}
          />
        )
      ) : null}

      <ManagerDetailPanel
        id={state.openId}
        fallbackTitle={open?.nome}
        canEdit={canEdit}
        tab={state.tab}
        tabHref={(tab) => {
          const next = withManagerListState(new URLSearchParams(params.toString()), { tab });
          const query = next.toString();
          return query ? `${pathname}?${query}` : pathname;
        }}
        onClose={() => go({ openId: null })}
        onChanged={reload}
      />
    </section>
  );
}
