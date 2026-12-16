'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';

import { DataTable } from '@/shared/components/ui/DataTable';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { ANBIMA_CLASS_LABELS } from '@/shared/config/fundSheet';
import { parseUrlContext, toSearchParams } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatNumber } from '@/shared/utils/format';

import { getFundDraft, listFunds } from '../services/fund.service';
import { draftToFundForm } from '../utils/fundForm';
import {
  parseFundListState,
  toFundApiQuery,
  withFundListState,
  type FundListState,
} from '../utils/fundQuery';

import { FundDetailPanel } from './FundDetailPanel';
import { FundFormModal } from './FundFormModal';

/** A chave leva a versão (`query#n`): escrever muda a versão e recarrega. */
const loadList = (key: string) => listFunds(new URLSearchParams(key.split('#')[0]));
const loadDraft = (structuringId: string) => getFundDraft(structuringId);

/** O PL de cada fundo, pelo id (o da visão da casa; a casca junta, e a tela só mostra). */
export interface FundPl {
  /** Ainda carregando: a coluna mostra "…" em vez de vazio. */
  loading: boolean;
  byFundId: Readonly<Record<string, number>>;
}

/**
 * Cadastro › Fundos: cada fundo com tipo (FII, Multimercado...), gestora, administrador, subclasses
 * ativas e PL. São poucos: a lista
 * não tem busca, filtro nem coluna de pendência (pedidos de 27/11/2026), e o nome vai sempre em
 * maiúsculas. A linha abre o fundo num painel lateral com a estrutura de subclasses, taxas, contas,
 * documentos e histórico.
 */
export interface FundCatalogProps {
  /** Criar e editar fundo e subclasse (`editar_cadastro`). */
  canEdit: boolean;
  /** O PL de cada fundo, quando a casca o traz. */
  pl?: FundPl;
}

export function FundCatalog({ canEdit, pl }: FundCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseFundListState(params);
  const context = parseUrlContext(params);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const apiQuery = toFundApiQuery(context).toString();
  const remote = useRemote([apiQuery, version].join('#'), loadList);
  const draft = useRemote(canEdit ? state.fromStructuring : null, loadDraft);

  const go = (change: Partial<FundListState>) => {
    const query = withFundListState(new URLSearchParams(params.toString()), change).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const data = remote?.status === 'ready' ? remote.data : null;
  const contextQuery = toSearchParams({
    referenceDate: context.referenceDate,
    knownAt: context.knownAt,
  }).toString();

  return (
    <section className="flex flex-col gap-4" aria-label="Fundos">
      {canEdit ? (
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => setCreating(true)}>
            Novo fundo
          </Button>
        </div>
      ) : null}

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {data ? (
        data.fundos.length === 0 ? (
          <EmptyState title="Nenhum fundo cadastrado">
            Os fundos entram pela carga ou pelo botão Novo fundo.
          </EmptyState>
        ) : (
          <>
            <DataTable
              caption="Fundos do cadastro"
              rows={data.fundos}
              getRowKey={(row) => row.id}
              selectedKey={state.openId ?? undefined}
              onRowClick={(row) => go({ openId: row.id })}
              columns={[
                { key: 'nome', header: 'Fundo', render: (row) => row.nome.toUpperCase() },
                {
                  key: 'tipo',
                  header: 'Tipo',
                  render: (row) =>
                    row.classe_anbima
                      ? (ANBIMA_CLASS_LABELS[row.classe_anbima] ?? row.classe_anbima)
                      : null,
                },
                {
                  key: 'cnpj',
                  header: 'CNPJ',
                  numeric: true,
                  render: (row) => formatCnpj(row.cnpj),
                },
                { key: 'gestora', header: 'Gestora', render: (row) => row.gestora?.nome ?? null },
                {
                  key: 'administrador',
                  header: 'Administrador',
                  render: (row) => row.administrador?.nome ?? null,
                },
                {
                  key: 'classes',
                  header: 'Subclasses',
                  numeric: true,
                  render: (row) => String(row.classes_ativas),
                },
                {
                  key: 'pl',
                  header: 'PL',
                  numeric: true,
                  render: (row) => {
                    const value = pl?.byFundId[row.id];
                    if (value !== undefined) return formatCurrency(value);
                    return pl?.loading ? '…' : null;
                  },
                },
              ]}
            />
            <p className="tnum text-body-md text-ink-secondary">
              {formatNumber(data.fundos.length)} fundos
            </p>
          </>
        )
      ) : null}

      <FundDetailPanel
        id={state.openId}
        contextQuery={contextQuery}
        fallbackTitle={data?.fundos.find((row) => row.id === state.openId)?.nome}
        canEdit={canEdit}
        tab={state.tab}
        tabHref={(tab) => {
          const query = withFundListState(new URLSearchParams(params.toString()), {
            tab,
          }).toString();
          return query ? `${pathname}?${query}` : pathname;
        }}
        onClose={() => go({ openId: null })}
        onChanged={() => setVersion((v) => v + 1)}
      />
      {draft?.status === 'error' ? (
        <ErrorState code={draft.code}>{draft.message}</ErrorState>
      ) : null}
      {creating ? (
        <FundFormModal
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            setVersion((v) => v + 1);
            go({ openId: id });
          }}
        />
      ) : null}
      {draft?.status === 'ready' ? (
        <FundFormModal
          key={draft.data.estruturacao_id}
          initial={draftToFundForm(draft.data)}
          structuringId={draft.data.estruturacao_id}
          draftFee={draft.data.taxa_gestao}
          onClose={() => go({ fromStructuring: null })}
          onSaved={(id) => {
            setVersion((v) => v + 1);
            go({ fromStructuring: null, openId: id });
          }}
        />
      ) : null}
    </section>
  );
}
