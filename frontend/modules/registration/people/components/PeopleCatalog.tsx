'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatNumber } from '@/shared/utils/format';

import { getPersonOptions, listPeople } from '../services/person.service';
import {
  parsePersonListState,
  toPersonApiQuery,
  withPersonListState,
  type PersonListState,
} from '../utils/personQuery';
import {
  KIND_LABELS,
  PENDENCY_LABELS,
  RISK_LABELS,
  ROLE_LABELS,
  label,
} from '../utils/personLabels';

import { KycBadge } from './KycBadge';
import { PersonDetailPanel } from './PersonDetailPanel';
import { PersonFormModal } from './PersonFormModal';

/** A chave leva a versão (`query#n`): escrever muda a versão e recarrega. */
const loadList = (key: string) => listPeople(new URLSearchParams(key.split('#')[0]));
const loadOptions = () => getPersonOptions();

const ROLE_FILTERS = ['cotista', 'devedor', 'contraparte', 'prestador', 'contato'] as const;

export interface PeopleCatalogProps {
  /** Criar e editar pessoa, papel e documento (`editar_cadastro`). */
  canEdit: boolean;
}

/**
 * Cadastro › Pessoas: quem é cada pessoa e que papel tem (cotista, devedor, contraparte,
 * prestador ou contato), com o KYC e o que falta para o cadastro fechar.
 */
export function PeopleCatalog({ canEdit }: PeopleCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parsePersonListState(params);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const remote = useRemote(`${toPersonApiQuery(state).toString()}#${version}`, loadList);
  const options = useRemote('opcoes', loadOptions);

  const go = (change: Partial<PersonListState>) => {
    const next = withPersonListState(new URLSearchParams(params.toString()), change);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const reload = () => setVersion((v) => v + 1);

  const data = remote?.status === 'ready' ? remote.data : null;
  const fundOptions = options?.status === 'ready' ? options.data : null;
  const open = data?.pessoas.find((row) => row.id === state.openId);
  const filtered =
    state.search !== '' ||
    state.role !== 'todos' ||
    state.kind !== 'todos' ||
    state.issue !== 'todos';

  return (
    <section className="flex flex-col gap-4" aria-label="Pessoas">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SearchBox
          key={state.search}
          initial={state.search}
          onSubmit={(search) => go({ search })}
          hint="Nome, nome fantasia ou documento"
          placeholder="Ex.: Maria, 12.345.678/0001-90"
        />
        {canEdit ? (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nova pessoa
          </Button>
        ) : null}
      </div>

      <FilterChips<PersonListState['role']>
        label="Filtrar por papel"
        value={state.role}
        onChange={(role) => go({ role })}
        options={[
          { id: 'todos', label: 'Todos' },
          ...ROLE_FILTERS.map((role) => ({
            id: role,
            label: label(ROLE_LABELS, role),
            count: data?.por_papel[role] ?? null,
          })),
        ]}
      />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <FilterChips<PersonListState['kind']>
          label="Filtrar por tipo"
          value={state.kind}
          onChange={(kind) => go({ kind })}
          options={[
            { id: 'todos', label: 'PF e PJ' },
            { id: 'pf', label: 'PF' },
            { id: 'pj', label: 'PJ' },
          ]}
        />
        <FilterChips<PersonListState['issue']>
          label="Filtrar por pendência"
          value={state.issue}
          onChange={(issue) => go({ issue })}
          options={[
            { id: 'todos', label: 'Todas' },
            { id: 'com_pendencia', label: 'Com pendência', count: data?.com_pendencia ?? null },
            {
              id: 'sem_documento',
              label: PENDENCY_LABELS.sem_documento,
              count: data?.pendencias.sem_documento ?? null,
            },
            {
              id: 'sem_papel',
              label: PENDENCY_LABELS.sem_papel,
              count: data?.pendencias.sem_papel ?? null,
            },
            {
              id: 'kyc_pendente',
              label: PENDENCY_LABELS.kyc_pendente,
              count: data?.pendencias.kyc_pendente ?? null,
            },
            {
              id: 'kyc_vencido',
              label: PENDENCY_LABELS.kyc_vencido,
              count: data?.pendencias.kyc_vencido ?? null,
            },
          ]}
        />
      </div>

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {data ? (
        data.pessoas.length === 0 ? (
          filtered ? (
            <EmptyState title="Nenhuma pessoa neste filtro">
              Mude a busca, o papel, o tipo ou a pendência.
            </EmptyState>
          ) : (
            <EmptyState title="Nenhuma pessoa cadastrada ainda">
              Os cotistas e demais pessoas do sistema anterior entram depois, pela migração.
              {canEdit ? ' Enquanto isso, use "Nova pessoa" para cadastrar uma.' : ''}
            </EmptyState>
          )
        ) : (
          <>
            <DataTable
              caption="Pessoas do cadastro"
              rows={data.pessoas}
              getRowKey={(row) => row.id}
              selectedKey={state.openId ?? undefined}
              onRowClick={(row) => go({ openId: row.id })}
              columns={[
                {
                  key: 'nome',
                  header: 'Pessoa',
                  render: (row) => (
                    <span className="flex flex-col py-1">
                      <span>{row.nome}</span>
                      {row.nome_fantasia ? (
                        <span className="text-caption text-ink-mute">{row.nome_fantasia}</span>
                      ) : null}
                    </span>
                  ),
                },
                { key: 'tipo', header: 'Tipo', render: (row) => label(KIND_LABELS, row.tipo) },
                {
                  key: 'documento',
                  header: 'Documento',
                  numeric: true,
                  render: (row) => row.documento,
                },
                {
                  key: 'papeis',
                  header: 'Papéis',
                  render: (row) =>
                    row.papeis.length === 0 ? null : (
                      <span className="flex flex-wrap gap-1">
                        {row.papeis.map((role) => (
                          <Pill key={role}>{label(ROLE_LABELS, role)}</Pill>
                        ))}
                      </span>
                    ),
                },
                {
                  key: 'kyc',
                  header: 'KYC',
                  render: (row) => (
                    <span className="flex items-center gap-2">
                      <KycBadge state={row.kyc} />
                      {row.kyc_validade ? (
                        <span className="tnum text-caption text-ink-mute">
                          até {formatDate(row.kyc_validade)}
                        </span>
                      ) : null}
                    </span>
                  ),
                },
                {
                  key: 'risco',
                  header: 'Risco',
                  render: (row) => (row.risco ? label(RISK_LABELS, row.risco) : null),
                },
                {
                  key: 'pendencias',
                  header: 'Pendências',
                  render: (row) => (
                    <PendencyTags
                      labels={row.pendencias.map((code) => label(PENDENCY_LABELS, code))}
                    />
                  ),
                },
              ]}
            />
            <nav aria-label="Paginação" className="flex items-center justify-between text-body-md">
              <span className="tnum text-ink-secondary">
                {formatNumber(data.paginacao.total)} pessoas · página {data.paginacao.pagina} de{' '}
                {Math.max(1, data.paginacao.total_paginas)}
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

      <PersonDetailPanel
        id={state.openId}
        fallbackTitle={open?.nome}
        canEdit={canEdit}
        options={fundOptions}
        onClose={() => go({ openId: null })}
        onOpenPerson={(id) => go({ openId: id })}
        onChanged={reload}
      />
      {creating ? (
        <PersonFormModal
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            reload();
            go({ openId: id });
          }}
        />
      ) : null}
    </section>
  );
}
