'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext, toSearchParams } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatNumber } from '@/shared/utils/format';

import { getFundDraft, listFunds } from '../services/fund.service';
import { FUND_ISSUE_LABELS, type FundIssueFilter } from '../types/fund.types';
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

const FILTERS: { id: FundIssueFilter; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'com_pendencia', label: 'Com pendência' },
  { id: 'sem_gestora', label: FUND_ISSUE_LABELS.sem_gestora },
  { id: 'tipo_de_classe_sugerido', label: FUND_ISSUE_LABELS.tipo_de_classe_sugerido },
  { id: 'sem_tipo_anbima', label: FUND_ISSUE_LABELS.sem_tipo_anbima },
];

const issueLabel = (issue: string) =>
  FUND_ISSUE_LABELS[issue as keyof typeof FUND_ISSUE_LABELS] ?? issue;

/**
 * Cadastro › Fundos e classes: cada fundo com gestora, administrador e classes. A linha abre o
 * fundo num painel lateral com a estrutura de classes (inclusive as encerradas), taxas, o nome
 * em cada fonte e a fonte de cada campo.
 */
export interface FundCatalogProps {
  /** Criar e editar fundo e classe (`editar_cadastro`). */
  canEdit: boolean;
}

export function FundCatalog({ canEdit }: FundCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseFundListState(params);
  const context = parseUrlContext(params);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const apiQuery = toFundApiQuery(state, context).toString();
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SearchBox
          key={state.search}
          initial={state.search}
          onSubmit={(search) => go({ search })}
          hint="Nome, CNPJ, ISIN de classe ou nome em qualquer fonte"
          placeholder="Ex.: FII HIGH, 41.778.415/0001-78"
        />
        {canEdit ? (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Novo fundo
          </Button>
        ) : null}
      </div>
      <FilterChips<FundIssueFilter>
        label="Filtrar por pendência"
        value={state.issue}
        onChange={(issue) => go({ issue })}
        options={FILTERS.map((filter) => ({
          ...filter,
          count: filter.id === 'todos' ? null : (data?.pendencias[filter.id] ?? null),
        }))}
      />

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {data ? (
        data.fundos.length === 0 ? (
          <EmptyState title="Nenhum fundo neste filtro">Mude a busca ou a pendência.</EmptyState>
        ) : (
          <>
            <DataTable
              caption="Fundos do cadastro"
              rows={data.fundos}
              getRowKey={(row) => row.id}
              selectedKey={state.openId ?? undefined}
              onRowClick={(row) => go({ openId: row.id })}
              columns={[
                { key: 'nome', header: 'Fundo', render: (row) => row.nome },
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
                  header: 'Classes',
                  numeric: true,
                  render: (row) =>
                    row.classes_encerradas > 0
                      ? `${row.classes_ativas} (+${row.classes_encerradas} encerradas)`
                      : String(row.classes_ativas),
                },
                {
                  key: 'pendencias',
                  header: 'Pendências',
                  render: (row) => <PendencyTags labels={row.pendencias.map(issueLabel)} />,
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
            go({ openId: id, issue: 'todos' });
          }}
        />
      ) : null}
      {draft?.status === 'ready' ? (
        <FundFormModal
          key={draft.data.estruturacao_id}
          initial={draftToFundForm(draft.data)}
          structuringId={draft.data.estruturacao_id}
          onClose={() => go({ fromStructuring: null })}
          onSaved={(id) => {
            setVersion((v) => v + 1);
            go({ fromStructuring: null, openId: id, issue: 'todos' });
          }}
        />
      ) : null}
    </section>
  );
}
