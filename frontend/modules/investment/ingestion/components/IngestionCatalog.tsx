'use client';

import { FilePlus2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { FileItem } from '../schemas/ingestion.schemas';
import { listFiles } from '../services/ingestion.service';
import {
  FILE_FILTER_LABELS,
  FILE_FILTERS,
  label,
  SOURCE_LABELS,
  type FileFilter,
} from '../types/ingestion.types';
import {
  formatInstant,
  parseIngestionState,
  toFilesApiQuery,
  withIngestionState,
  type IngestionState,
} from '../utils/ingestionQuery';

import { FileDetailPanel } from './FileDetailPanel';
import { PositionLinesModal } from './PositionLinesModal';
import { SendFileFlow } from './SendFileFlow';
import { ValidationStatus, type ValidationState } from './ValidationStatus';

/** A chave leva a versão (`query#n`): enviar ou reprocessar muda a versão e recarrega. */
const loadList = (key: string) => listFiles(new URLSearchParams(key.split('#')[0]));

const FILTERS: { id: FileFilter | 'todos'; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  ...FILE_FILTERS.map((id) => ({ id, label: FILE_FILTER_LABELS[id] })),
];

function fileStatus(file: FileItem): ValidationState {
  const status = file.ultima_execucao?.situacao;
  if (status === 'recusada') return 'refused';
  if (status === 'falhou') return 'failed';
  if (status !== 'concluida') return 'waiting';
  if (file.tem_erro_de_leitura || file.pendentes > 0 || file.nao_conciliadas > 0 || !file.carteiras)
    return 'attention';
  return file.achados > 0 || file.tem_aviso_de_valores ? 'warning' : 'valid';
}

function useIngestionUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseIngestionState(params);
  const go = (change: Partial<IngestionState>) => {
    const query = withIngestionState(new URLSearchParams(params.toString()), change).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  return { state, go };
}

/** A ação primária abre a validação de uma nova carteira. */
export function SendFileButton() {
  const { go } = useIngestionUrl();
  return (
    <Button
      variant="primary"
      icon={<FilePlus2 size={16} aria-hidden="true" />}
      onClick={() => go({ sending: true, fileId: null, positionId: null })}
    >
      Nova carteira
    </Button>
  );
}

/**
 * Mostra o histórico de arquivos e abre a validação de uma nova carteira.
 */
export function IngestionCatalog({ canSend }: { canSend: boolean }) {
  const { state, go } = useIngestionUrl();
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${toFilesApiQuery(state).toString()}#${version}`, loadList);
  const refresh = () => setVersion((current) => current + 1);

  const data = remote?.status === 'ready' ? remote.data : null;
  const showUpload = canSend && state.sending;

  return (
    <section className="flex flex-col gap-4" aria-labelledby="portfolio-history">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="portfolio-history" className="text-heading-lg text-ink-heading">
          Histórico de arquivos
        </h2>
        <Link
          href="/operacao/fundos"
          className="text-body-md text-primary underline-offset-2 hover:underline"
        >
          Consultar carteiras por fundo
        </Link>
      </div>
      <SearchBox
        key={state.search}
        initial={state.search}
        onSubmit={(search) => go({ search })}
        hint="Busque pelo nome do fundo, CNPJ ou nome do arquivo"
        placeholder="Buscar no histórico"
      />
      <FilterChips<FileFilter | 'todos'>
        label="Filtrar arquivos"
        value={state.filter}
        onChange={(filter) => go({ filter })}
        options={FILTERS.map((filter) => ({
          ...filter,
          count: filter.id === 'todos' ? null : (data?.contagens[filter.id] ?? null),
        }))}
      />

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {data ? (
        data.arquivos.length === 0 ? (
          <EmptyState
            title={
              data.total_recebidos === 0 ? 'Nenhum arquivo recebido' : 'Nenhum arquivo neste filtro'
            }
          >
            {data.total_recebidos === 0
              ? 'Use Nova carteira para validar o XML do administrador e salvá-lo aqui.'
              : 'Mude a busca ou o filtro.'}
          </EmptyState>
        ) : (
          <>
            <DataTable
              caption="Histórico de arquivos de carteira"
              rows={data.arquivos}
              getRowKey={(row) => row.id}
              selectedKey={state.fileId ?? undefined}
              onRowClick={(row) => go({ fileId: row.id })}
              columns={[
                {
                  key: 'arquivo',
                  header: 'Fundo e arquivo',
                  render: (row) => (
                    <span className="flex flex-col">
                      <span className="tnum">
                        {row.fundos.map((f) => f.nome_no_arquivo ?? f.cnpj).join(' · ') ||
                          'Fundo não identificado'}
                      </span>
                      <span className="break-all text-caption text-ink-secondary">{row.nome}</span>
                    </span>
                  ),
                },
                {
                  key: 'data',
                  header: 'Data da carteira',
                  numeric: true,
                  render: (row) =>
                    row.primeira_data === row.ultima_data
                      ? formatDate(row.primeira_data)
                      : `${formatDate(row.primeira_data)} – ${formatDate(row.ultima_data)}`,
                },
                {
                  key: 'recebido',
                  header: 'Recebido em',
                  numeric: true,
                  render: (row) => formatInstant(row.recebido_em),
                },
                {
                  key: 'leitura',
                  header: 'Validação',
                  render: (row) => <ValidationStatus state={fileStatus(row)} />,
                },
                {
                  key: 'fonte',
                  header: 'Origem',
                  render: (row) => label(SOURCE_LABELS, row.fonte),
                },
              ]}
            />
            <p className="tnum text-body-md text-ink-secondary">
              {formatNumber(data.arquivos.length)} arquivos
              {data.total_recebidos >= data.limite
                ? ` (os ${formatNumber(data.limite)} mais recentes)`
                : ''}
            </p>
          </>
        )
      ) : null}

      <FileDetailPanel
        id={showUpload ? null : state.fileId}
        version={version}
        fallbackTitle={data?.arquivos.find((row) => row.id === state.fileId)?.nome}
        // Esc fecha só o que está por cima: com as linhas abertas, fecha as linhas.
        onClose={() => go(state.positionId ? { positionId: null } : { fileId: null })}
        onOpenLines={(positionId) => go({ positionId })}
      />
      <PositionLinesModal
        id={showUpload ? null : state.positionId}
        onClose={() => go({ positionId: null })}
      />
      {showUpload ? (
        <SendFileFlow
          onClose={() => go({ sending: false })}
          onOpenFile={(fileId) => go({ sending: false, fileId, positionId: null })}
          onSent={refresh}
        />
      ) : null}
    </section>
  );
}
