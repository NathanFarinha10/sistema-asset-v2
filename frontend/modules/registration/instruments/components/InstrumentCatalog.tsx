'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { DESKS } from '@/shared/config/navigation';
import { parseUrlContext, toSearchParams } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatNumber } from '@/shared/utils/format';

import type { InstrumentListItem } from '../schemas/instrument.schemas';
import {
  LINE_DRAFT_PARAMS,
  parseLineDraftParams,
  parseProspectDraftParam,
} from '../schemas/lineDraft.schemas';
import { getLineDraft, getProspectDraft, listInstruments } from '../services/instrument.service';
import {
  CATEGORY_LABELS,
  IDENTIFIER_KIND_LABELS,
  INSTRUMENT_CATEGORIES,
  ISSUE_LABELS,
  type IssueFilter,
} from '../types/instrument.types';
import {
  parseCatalogState,
  toApiQuery,
  withCatalogState,
  type CatalogState,
} from '../utils/catalogQuery';

import { InstrumentDetailPanel } from './InstrumentDetailPanel';
import { InstrumentFormModal } from './InstrumentFormModal';

/** A chave leva a versão (`query#n`): escrever muda a versão e recarrega. */
const loadList = (key: string) => listInstruments(new URLSearchParams(key.split('#')[0]));
const loadProspectDraft = (prospectId: string) => getProspectDraft(prospectId);
const loadDraft = (key: string) => {
  const [positionId, line] = key.split('#');
  return getLineDraft(positionId, Number(line));
};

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

const ISSUE_FILTERS: { id: IssueFilter; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'com_pendencia', label: 'Com pendência' },
  { id: 'sem_identificador', label: ISSUE_LABELS.sem_identificador },
  { id: 'uniao_pendente', label: ISSUE_LABELS.uniao_pendente },
  { id: 'cota_sem_cnpj', label: ISSUE_LABELS.cota_sem_cnpj },
];

const issueLabel = (issue: string) => ISSUE_LABELS[issue as keyof typeof ISSUE_LABELS] ?? issue;

/**
 * Cadastro › Instrumentos: a bancada do dado mestre. Abre filtrada em "com pendência"; a
 * linha abre o instrumento num painel lateral, com identificadores, a fonte de cada campo e
 * as propostas de união. Tudo obedece à data e ao conhecimento da URL (ADR 0004).
 */
export interface InstrumentCatalogProps {
  /** Criar e editar instrumento, e pedir união ou separação (`editar_cadastro`). */
  canEdit: boolean;
}

export function InstrumentCatalog({ canEdit }: InstrumentCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseCatalogState(params);
  const context = parseUrlContext(params);
  const apiQuery = toApiQuery(state, context).toString();
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  // Aberto pela pendência "Papel do arquivo sem cadastro": o Novo instrumento vem preenchido.
  const fromLine = parseLineDraftParams(params);
  const [createdFrom, setCreatedFrom] = useState<{ pendencyId: string | null } | null>(null);
  const draft = useRemote(
    fromLine && canEdit ? `${fromLine.novo_da_carteira}#${fromLine.linha}` : null,
    loadDraft
  );
  // Aberto por um ativo recomendado em Oportunidades › Novos Ativos.
  const fromProspect = parseProspectDraftParam(params);
  const prospectDraft = useRemote(canEdit ? fromProspect : null, loadProspectDraft);
  const remote = useRemote(`${apiQuery}#${version}`, loadList);

  const go = (change: Partial<CatalogState>, dropDraft = false) => {
    const next = withCatalogState(new URLSearchParams(params.toString()), change);
    if (dropDraft) for (const key of [...LINE_DRAFT_PARAMS, 'novo_do_ativo']) next.delete(key);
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
        <SearchBox
          key={state.search}
          initial={state.search}
          onSubmit={(search) => go({ search })}
          hint="Nome, ISIN, código CETIP ou ticker"
          placeholder="Ex.: HABT11, BRIMWLCRICW3"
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
        {canEdit ? (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Novo instrumento
          </Button>
        ) : null}
      </div>

      {fromLine && !canEdit ? (
        <p role="status" className="rounded-md bg-canvas-soft px-4 py-3 text-body-md text-ink">
          Esta pendência pede um instrumento novo, e o seu papel não cadastra instrumentos. Peça a
          quem tem a capacidade de editar o cadastro.
        </p>
      ) : null}
      {draft?.status === 'error' ? (
        <ErrorState title="Não foi possível abrir o novo instrumento" code={draft.code}>
          {draft.message}
        </ErrorState>
      ) : null}
      {createdFrom ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-canvas-soft px-4 py-3 text-body-md text-ink"
        >
          <span>
            Instrumento cadastrado. As carteiras em que o papel aparecia sem cadastro estão sendo
            relidas, e a pendência se fecha sozinha em instantes.
          </span>
          {createdFrom.pendencyId ? (
            <Link
              className="text-primary underline-offset-2 hover:underline"
              href={`/atividades/filas?area=backoffice&visao=fechados&item=${createdFrom.pendencyId}`}
            >
              Ver a pendência
            </Link>
          ) : null}
        </div>
      ) : null}

      <FilterChips<IssueFilter>
        label="Filtrar por pendência"
        value={state.issue}
        onChange={(issue) => go({ issue })}
        options={ISSUE_FILTERS.map((filter) => ({
          ...filter,
          count: filter.id === 'todos' ? null : (data?.pendencias[filter.id] ?? null),
        }))}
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
                  render: (row) => <PendencyTags labels={row.pendencias.map(issueLabel)} />,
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
        canEdit={canEdit}
        tab={state.tab}
        tabHref={(tab) => {
          const query = withCatalogState(new URLSearchParams(params.toString()), {
            tab,
          }).toString();
          return query ? `${pathname}?${query}` : pathname;
        }}
        onClose={() => go({ openId: null })}
        onChanged={() => setVersion((v) => v + 1)}
      />
      {creating ? (
        <InstrumentFormModal
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            setVersion((v) => v + 1);
            go({ openId: id, issue: 'todos' });
          }}
        />
      ) : null}
      {prospectDraft?.status === 'error' ? (
        <ErrorState title="Não foi possível abrir o novo instrumento" code={prospectDraft.code}>
          {prospectDraft.message}
        </ErrorState>
      ) : null}
      {fromProspect && prospectDraft?.status === 'ready' ? (
        <InstrumentFormModal
          prospectDraft={prospectDraft.data}
          onClose={() => go({}, true)}
          onSaved={(id) => {
            setVersion((v) => v + 1);
            go({ openId: id, issue: 'todos' }, true);
          }}
        />
      ) : null}
      {fromLine && draft?.status === 'ready' ? (
        <InstrumentFormModal
          draft={draft.data}
          onClose={() => go({}, true)}
          onSaved={(id) => {
            setCreatedFrom({ pendencyId: fromLine.pendencia });
            setVersion((v) => v + 1);
            go({ openId: id, issue: 'todos' }, true);
          }}
        />
      ) : null}
    </section>
  );
}
