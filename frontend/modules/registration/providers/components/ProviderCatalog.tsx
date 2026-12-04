'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatNumber } from '@/shared/utils/format';

import { listProviders } from '../services/provider.service';
import { ROLE_LABELS, STATUS_LABELS, label } from '../utils/providerLabels';
import {
  parseProviderListState,
  withProviderListState,
  type ProviderListState,
} from '../utils/providerQuery';

import { NewProviderModal } from './NewProviderModal';
import { ProviderDetailPanel } from './ProviderDetailPanel';

/** A chave é a versão: escrever muda a versão e recarrega. São poucos prestadores: a lista vem inteira. */
const loadList = () => listProviders(new URLSearchParams());

export interface ProviderCatalogProps {
  /** Cadastrar, editar a ficha, os contatos, os contratos e os documentos (`editar_cadastro`). */
  canEdit: boolean;
}

/**
 * Cadastro › Prestadores: quem presta serviço aos fundos da casa (administrador, custodiante,
 * auditor, escriturador, distribuidor, agência de rating e os outros prestadores), pelo CNPJ, com as
 * funções, quantos fundos atende e quantos contratos tem em vigor. Quem aparece nos fundos entra
 * sozinho; o botão serve para quem nenhum fundo usa ainda. Como Gestoras e Fundos, a lista é enxuta:
 * sem busca nem filtro. O detalhe fica na ficha.
 */
export function ProviderCatalog({ canEdit }: ProviderCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseProviderListState(params);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const remote = useRemote(`lista#${version}`, loadList);

  const go = (change: Partial<ProviderListState>) => {
    const next = withProviderListState(new URLSearchParams(params.toString()), change);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const reload = () => setVersion((v) => v + 1);

  const data = remote?.status === 'ready' ? remote.data : null;
  const open = data?.prestadores.find((row) => row.cnpj === state.openCnpj);

  return (
    <section className="flex flex-col gap-4" aria-label="Prestadores">
      {canEdit ? (
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => setCreating(true)}>
            Novo prestador
          </Button>
        </div>
      ) : null}

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={4} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {data ? (
        data.prestadores.length === 0 ? (
          <EmptyState title="Nenhum prestador">
            Os prestadores aparecem aqui assim que um fundo informa o administrador, o custodiante
            ou outro prestador, ou pelo botão Novo prestador.
          </EmptyState>
        ) : (
          <>
            <DataTable
              caption="Prestadores dos fundos"
              rows={data.prestadores}
              getRowKey={(row) => row.cnpj}
              selectedKey={state.openCnpj ?? undefined}
              onRowClick={(row) => go({ openCnpj: row.cnpj })}
              columns={[
                {
                  key: 'nome',
                  header: 'Prestador',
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
                  key: 'funcoes',
                  header: 'Funções',
                  render: (row) =>
                    row.funcoes.length === 0 ? null : (
                      <span className="flex flex-wrap gap-1 py-1">
                        {row.funcoes.map((role) => (
                          <Pill key={role}>{label(ROLE_LABELS, role)}</Pill>
                        ))}
                      </span>
                    ),
                },
                {
                  key: 'fundos',
                  header: 'Fundos',
                  numeric: true,
                  render: (row) => formatNumber(row.fundos),
                },
                {
                  key: 'contratos',
                  header: 'Contratos em vigor',
                  numeric: true,
                  render: (row) => formatNumber(row.contratos_vigentes),
                },
                {
                  key: 'situacao',
                  header: 'Situação',
                  render: (row) => label(STATUS_LABELS, row.situacao),
                },
              ]}
            />
            <p className="tnum text-body-md text-ink-secondary">
              {formatNumber(data.prestadores.length)} prestadores
            </p>
          </>
        )
      ) : null}

      <ProviderDetailPanel
        cnpj={state.openCnpj}
        fallbackTitle={open?.nome}
        canEdit={canEdit}
        tab={state.tab}
        tabHref={(tab) => {
          const next = withProviderListState(new URLSearchParams(params.toString()), { tab });
          const query = next.toString();
          return query ? `${pathname}?${query}` : pathname;
        }}
        onClose={() => go({ openCnpj: null })}
        onChanged={reload}
      />
      {creating ? (
        <NewProviderModal
          onClose={() => setCreating(false)}
          onSaved={(cnpj) => {
            setCreating(false);
            reload();
            go({ openCnpj: cnpj });
          }}
        />
      ) : null}
    </section>
  );
}
