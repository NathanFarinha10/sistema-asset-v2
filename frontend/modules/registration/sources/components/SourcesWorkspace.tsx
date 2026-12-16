'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { IDENTIFIER_KIND_LABELS, vocabularyLabel } from '@/shared/config/instruments';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { Correspondence } from '../schemas/sources.schemas';
import {
  endCorrespondence,
  listCorrespondences,
  listSources,
  listUnmatched,
} from '../services/sources.service';

import { NewCorrespondenceModal } from './NewCorrespondenceModal';
import { SourceContracts } from './SourceContracts';
import { UnmatchedBench } from './UnmatchedBench';

type View = 'fontes' | 'correspondencias' | 'sem_par';
const VIEWS: View[] = ['fontes', 'correspondencias', 'sem_par'];

const loadSources = () => listSources();
const loadUnmatched = () => listUnmatched();
/** A chave leva a versão (`query#n`): escrever muda a versão e recarrega. */
const loadCorrespondences = (key: string) =>
  listCorrespondences(new URLSearchParams(key.split('#')[0]));

const ENTITY_LABELS = { instrumento: 'Instrumento', fundo: 'Fundo', classe: 'Subclasse' } as const;
const KIND_LABELS: Record<string, string> = {
  ...IDENTIFIER_KIND_LABELS,
  chave_provisoria: 'Chave provisória',
};

/** Onde a entidade mora no Cadastro. */
const entityHref = (row: Correspondence) =>
  row.entidade_tipo === 'instrumento'
    ? `/cadastro/instrumentos?pendencia=todos&instrumento=${row.entidade_id}`
    : row.entidade_tipo === 'fundo'
      ? `/cadastro/fundos?fundo=${row.entidade_id}`
      : '/cadastro/fundos';

export interface SourcesWorkspaceProps {
  /** Criar e encerrar correspondência (`editar_cadastro`). */
  canEdit: boolean;
  /** Reprocessar o arquivo depois de ligar uma linha (`enviar_arquivo`). */
  canReprocess: boolean;
}

/**
 * Cadastro › Fontes e correspondências: de onde vem cada dado (o contrato de cada fonte, com a
 * saúde ao vivo), como cada fonte chama cada coisa (a tabela de correspondência) e as linhas de
 * carteira que ainda não casaram com o cadastro.
 */
export function SourcesWorkspace({ canEdit, canReprocess }: SourcesWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const requested = params.get('visao');
  const view: View = VIEWS.find((v) => v === requested) ?? 'fontes';
  const search = (params.get('busca') ?? '').trim().slice(0, 120);
  const source = params.get('fonte') ?? '';
  const entity = params.get('entidade') ?? '';
  const page = Number(params.get('pagina')) || 1;
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const [ending, setEnding] = useState<{ id: string | null; error: string | null }>({
    id: null,
    error: null,
  });

  const query = new URLSearchParams({ pagina: String(page), por_pagina: '50' });
  if (search) query.set('busca', search);
  if (source) query.set('fonte', source);
  if (entity) query.set('entidade', entity);

  const sources = useRemote(view === 'fontes' ? `fontes#${version}` : null, loadSources);
  const rows = useRemote(
    view === 'correspondencias' ? `${query.toString()}#${version}` : null,
    loadCorrespondences
  );
  const unmatched = useRemote(`sem_par#${version}`, loadUnmatched);

  const go = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(change)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const text = next.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };
  const reload = () => setVersion((v) => v + 1);
  const end = async (row: Correspondence) => {
    if (ending.id !== row.id) {
      setEnding({ id: row.id, error: null });
      return;
    }
    try {
      await endCorrespondence(row);
      setEnding({ id: null, error: null });
      reload();
    } catch (error) {
      setEnding({
        id: null,
        error: error instanceof Error ? error.message : 'A correspondência não foi encerrada.',
      });
    }
  };

  const data = rows?.status === 'ready' ? rows.data : null;
  const pending = unmatched?.status === 'ready' ? unmatched.data.length : null;

  return (
    <section className="flex flex-col gap-4" aria-label="Fontes e correspondências">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <FilterChips<View>
          label="Mostrar"
          value={view}
          onChange={(next) =>
            go({ visao: next === 'fontes' ? null : next, pagina: null, fonte: null })
          }
          options={[
            { id: 'fontes', label: 'Fontes', count: null },
            { id: 'correspondencias', label: 'Correspondências', count: null },
            { id: 'sem_par', label: 'Linhas sem par', count: pending },
          ]}
        />
        {canEdit && view === 'correspondencias' ? (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nova correspondência
          </Button>
        ) : null}
      </div>

      {view === 'fontes' ? (
        <>
          {sources?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
          {sources?.status === 'error' ? (
            <ErrorState code={sources.code}>{sources.message}</ErrorState>
          ) : null}
          {sources?.status === 'ready' ? <SourceContracts sources={sources.data} /> : null}
        </>
      ) : null}

      {view === 'correspondencias' ? (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <SearchBox
              key={search}
              initial={search}
              onSubmit={(value) => go({ busca: value || null, pagina: null })}
              hint="O código ou o nome como a fonte escreve, ou o nome da entidade"
              placeholder="Ex.: 22G0893940, FIDC HIGH SUB"
            />
            <Field label="De quem é" className="w-48">
              <Select
                value={entity}
                onChange={(event) => go({ entidade: event.target.value || null, pagina: null })}
              >
                <option value="">Tudo</option>
                <option value="instrumento">Instrumentos</option>
                <option value="fundo">Fundos</option>
                <option value="classe">Subclasses</option>
              </Select>
            </Field>
          </div>
          {data ? (
            <FilterChips<string>
              label="Filtrar por fonte"
              value={source}
              onChange={(next) => go({ fonte: next || null, pagina: null })}
              options={[
                { id: '', label: 'Todas as fontes', count: null },
                ...data.por_fonte.map((option) => ({
                  id: option.fonte,
                  label: option.nome,
                  count: option.correspondencias,
                })),
              ]}
            />
          ) : null}
          {ending.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {ending.error}
            </p>
          ) : null}
          {rows?.status === 'loading' ? <LoadingSkeleton variant="table" rows={8} /> : null}
          {rows?.status === 'error' ? (
            <ErrorState code={rows.code}>{rows.message}</ErrorState>
          ) : null}
          {data ? (
            data.correspondencias.length === 0 ? (
              <EmptyState title="Nenhuma correspondência neste filtro">
                Mude a busca ou a fonte. Um código que nenhuma fonte trouxe ainda não está aqui.
              </EmptyState>
            ) : (
              <>
                <DataTable
                  caption="Correspondências de código"
                  rows={data.correspondencias}
                  getRowKey={(row) => `${row.entidade_tipo}|${row.id}`}
                  columns={[
                    {
                      key: 'entidade',
                      header: 'É de',
                      render: (row) => (
                        <span className="flex flex-col">
                          <Link
                            className="text-primary underline-offset-2 hover:underline"
                            href={entityHref(row)}
                          >
                            {row.entidade_nome}
                          </Link>
                          <span className="text-caption text-ink-mute">
                            {ENTITY_LABELS[row.entidade_tipo]}
                          </span>
                        </span>
                      ),
                    },
                    {
                      key: 'tipo',
                      header: 'Tipo',
                      render: (row) => vocabularyLabel(KIND_LABELS, row.tipo),
                    },
                    {
                      key: 'valor',
                      header: 'Como a fonte chama',
                      render: (row) => <span className="tnum break-all">{row.valor}</span>,
                    },
                    { key: 'fonte', header: 'Fonte', render: (row) => row.fonte_nome },
                    {
                      key: 'visto',
                      header: 'Visto entre',
                      numeric: true,
                      render: (row) =>
                        row.visto_desde
                          ? `${formatDate(row.visto_desde)} – ${formatDate(row.visto_ate)}`
                          : `desde ${formatDate(row.vigente_desde)}`,
                    },
                    ...(canEdit
                      ? [
                          {
                            key: 'acao',
                            header: '',
                            render: (row: Correspondence) => (
                              <Button
                                size="sm"
                                variant={ending.id === row.id ? 'destructive' : 'ghost'}
                                onClick={() => void end(row)}
                              >
                                {ending.id === row.id ? 'Confirmar' : 'Encerrar'}
                              </Button>
                            ),
                          },
                        ]
                      : []),
                  ]}
                />
                <nav
                  aria-label="Paginação"
                  className="flex items-center justify-between text-body-md"
                >
                  <span className="tnum text-ink-secondary">
                    {formatNumber(data.paginacao.total)} correspondências · página{' '}
                    {data.paginacao.pagina} de {data.paginacao.total_paginas}
                  </span>
                  <span className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<ChevronLeft size={16} />}
                      disabled={data.paginacao.pagina <= 1}
                      onClick={() => go({ pagina: String(data.paginacao.pagina - 1) })}
                    >
                      Anterior
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<ChevronRight size={16} />}
                      disabled={data.paginacao.pagina >= data.paginacao.total_paginas}
                      onClick={() => go({ pagina: String(data.paginacao.pagina + 1) })}
                    >
                      Próxima
                    </Button>
                  </span>
                </nav>
              </>
            )
          ) : null}
        </>
      ) : null}

      {view === 'sem_par' ? (
        <>
          {unmatched?.status === 'loading' ? <LoadingSkeleton variant="table" rows={4} /> : null}
          {unmatched?.status === 'error' ? (
            <ErrorState code={unmatched.code}>{unmatched.message}</ErrorState>
          ) : null}
          {unmatched?.status === 'ready' ? (
            <UnmatchedBench
              lines={unmatched.data}
              canEdit={canEdit}
              canReprocess={canReprocess}
              onChanged={reload}
            />
          ) : null}
        </>
      ) : null}

      {creating ? (
        <NewCorrespondenceModal
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            reload();
          }}
        />
      ) : null}
    </section>
  );
}
