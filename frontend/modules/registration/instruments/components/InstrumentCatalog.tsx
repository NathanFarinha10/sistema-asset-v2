'use client';

import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { DESKS } from '@/shared/config/navigation';
import { parseUrlContext, toSearchParams } from '@/shared/lib/urlContext';
import { cn } from '@/shared/utils/cn';
import { formatNumber } from '@/shared/utils/format';

import { useRemote } from '../hooks/useRemote';
import type { InstrumentListItem, InstrumentListResponse } from '../schemas/instrument.schemas';
import { listInstruments } from '../services/instrument.service';
import {
  CATEGORY_LABELS,
  IDENTIFIER_KIND_LABELS,
  INSTRUMENT_CATEGORIES,
  ISSUE_LABELS,
  type IssueFilter,
} from '../types/instrument.types';
import {
  formatCnpj,
  parseCatalogState,
  toApiQuery,
  withCatalogState,
  type CatalogState,
} from '../utils/catalogQuery';

import { InstrumentDetailPanel } from './InstrumentDetailPanel';

const loadList = (key: string) => listInstruments(new URLSearchParams(key));

const deskLabel = (id: string) => DESKS.find((desk) => desk.id === id)?.label ?? id;

/** Os identificadores mais fortes primeiro: é por eles que a pessoa reconhece o papel. */
const KIND_ORDER = ['isin', 'cetip', 'ticker', 'selic_vencimento', 'matricula', 'rotulo_fonte'];

function IdentifierSummary({ row }: { row: InstrumentListItem }) {
  const sorted = [...row.identificadores].sort(
    (a, b) => KIND_ORDER.indexOf(a.tipo) - KIND_ORDER.indexOf(b.tipo)
  );
  const [first, ...rest] = sorted;
  if (!first) return null;
  const kind =
    IDENTIFIER_KIND_LABELS[first.tipo as keyof typeof IDENTIFIER_KIND_LABELS] ?? first.tipo;
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-caption text-ink-mute">{kind}</span>
      <span className="tnum">{first.valor}</span>
      {rest.length > 0 ? (
        <span className="tnum text-caption text-ink-mute">+{rest.length}</span>
      ) : null}
    </span>
  );
}

function IssueTags({ issues }: { issues: string[] }) {
  if (issues.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {issues.map((issue) => (
        <span
          key={issue}
          className="rounded-full bg-overdue-subdued px-2 py-0.5 text-caption whitespace-nowrap text-overdue"
        >
          {ISSUE_LABELS[issue as keyof typeof ISSUE_LABELS] ?? issue}
        </span>
      ))}
    </span>
  );
}

const ISSUE_FILTERS: { id: IssueFilter; label: string }[] = [
  { id: 'com_pendencia', label: 'Com pendência' },
  { id: 'sem_identificador', label: ISSUE_LABELS.sem_identificador },
  { id: 'uniao_pendente', label: ISSUE_LABELS.uniao_pendente },
  { id: 'cota_sem_cnpj', label: ISSUE_LABELS.cota_sem_cnpj },
  { id: 'todos', label: 'Todos' },
];

function IssueChips({
  value,
  counts,
  onChange,
}: {
  value: IssueFilter;
  counts: InstrumentListResponse['pendencias'] | null;
  onChange: (issue: IssueFilter) => void;
}) {
  return (
    <div role="group" aria-label="Filtrar por pendência" className="flex flex-wrap gap-2">
      {ISSUE_FILTERS.map((filter) => {
        const count = filter.id === 'todos' ? null : (counts?.[filter.id] ?? null);
        const active = value === filter.id;
        return (
          <button
            key={filter.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(filter.id)}
            className={cn(
              'flex h-8 cursor-pointer items-center gap-2 rounded-full border px-3 text-button-sm transition-colors',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
              active
                ? 'border-primary bg-primary-subdued text-primary'
                : 'border-hairline-input bg-canvas text-ink-secondary hover:bg-canvas-soft'
            )}
          >
            {filter.label}
            {count !== null ? (
              <span className="tnum text-caption">{formatNumber(count)}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function SearchForm({ initial, onSubmit }: { initial: string; onSubmit: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(value);
  };
  return (
    <form onSubmit={submit} role="search" className="flex items-end gap-2">
      <Field label="Buscar" className="w-80" hint="Nome, ISIN, código CETIP ou ticker">
        <TextInput
          type="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Ex.: HABT11, BRIMWLCRICW3"
        />
      </Field>
      <Button type="submit" variant="secondary" icon={<Search size={16} />} className="mb-5">
        Buscar
      </Button>
    </form>
  );
}

/**
 * Cadastro › Instrumentos: a bancada do dado mestre. Abre filtrada em "com pendência"; a
 * linha abre o instrumento num painel lateral, com identificadores, a fonte de cada campo e
 * as propostas de união. Tudo obedece à data e ao conhecimento da URL (ADR 0004).
 */
export function InstrumentCatalog() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseCatalogState(params);
  const context = parseUrlContext(params);
  const apiQuery = toApiQuery(state, context).toString();
  const remote = useRemote(apiQuery, loadList);

  const go = (change: Partial<CatalogState>) => {
    const next = withCatalogState(new URLSearchParams(params.toString()), change);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const data = remote?.status === 'ready' ? remote.data : null;
  const contextQuery = toSearchParams({
    referenceDate: context.referenceDate,
    knownAt: context.knownAt,
  }).toString();
  const openName = data?.instrumentos.find((row) => row.id === state.openId)?.nome;

  return (
    <section className="flex flex-col gap-4" aria-label="Instrumentos">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SearchForm
          key={state.search}
          initial={state.search}
          onSubmit={(search) => go({ search })}
        />
        <Field label="Categoria" className="w-56">
          <Select
            value={state.category ?? ''}
            onChange={(event) => go({ category: event.target.value || null })}
          >
            <option value="">Todas as categorias</option>
            {INSTRUMENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <IssueChips
        value={state.issue}
        counts={data?.pendencias ?? null}
        onChange={(issue) => go({ issue })}
      />

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={8} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {data ? (
        data.instrumentos.length === 0 ? (
          <EmptyState title="Nenhum instrumento neste filtro">
            {state.issue === 'com_pendencia'
              ? 'Nenhuma pendência no recorte: o cadastro está em dia.'
              : 'Mude a busca, a categoria ou a pendência.'}
          </EmptyState>
        ) : (
          <>
            <DataTable
              caption="Instrumentos do cadastro"
              rows={data.instrumentos}
              getRowKey={(row) => row.id}
              selectedKey={state.openId ?? undefined}
              onRowClick={(row) => go({ openId: row.id })}
              columns={[
                { key: 'nome', header: 'Instrumento', render: (row) => row.nome },
                {
                  key: 'categoria',
                  header: 'Categoria',
                  render: (row) =>
                    CATEGORY_LABELS[row.categoria as keyof typeof CATEGORY_LABELS] ?? row.categoria,
                },
                {
                  key: 'mesa',
                  header: 'Mesa',
                  render: (row) => <Pill>{deskLabel(row.mesa)}</Pill>,
                },
                {
                  key: 'id',
                  header: 'Identificador',
                  render: (row) => <IdentifierSummary row={row} />,
                },
                {
                  key: 'emissor',
                  header: 'Emissor (CNPJ)',
                  numeric: true,
                  render: (row) => formatCnpj(row.emissor_cnpj),
                },
                {
                  key: 'pendencias',
                  header: 'Pendências',
                  render: (row) => <IssueTags issues={row.pendencias} />,
                },
              ]}
            />
            <nav aria-label="Paginação" className="flex items-center justify-between text-body-md">
              <span className="tnum text-ink-secondary">
                {formatNumber(data.paginacao.total)} instrumentos · página {data.paginacao.pagina}{' '}
                de {data.paginacao.total_paginas}
              </span>
              <span className="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<ChevronLeft size={16} />}
                  disabled={data.paginacao.pagina <= 1}
                  onClick={() => go({ page: data.paginacao.pagina - 1 })}
                >
                  Anterior
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<ChevronRight size={16} />}
                  disabled={data.paginacao.pagina >= data.paginacao.total_paginas}
                  onClick={() => go({ page: data.paginacao.pagina + 1 })}
                >
                  Próxima
                </Button>
              </span>
            </nav>
          </>
        )
      ) : null}

      <InstrumentDetailPanel
        id={state.openId}
        contextQuery={contextQuery}
        fallbackTitle={openName}
        onClose={() => go({ openId: null })}
      />
    </section>
  );
}
