'use client';

import { Upload } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatNumber } from '@/shared/utils/format';

import { listFiles } from '../services/ingestion.service';
import {
  FILE_FILTER_LABELS,
  FILE_FILTERS,
  label,
  RUN_STATUS_LABELS,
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

/** A chave leva a versão (`query#n`): enviar ou reprocessar muda a versão e recarrega. */
const loadList = (key: string) => listFiles(new URLSearchParams(key.split('#')[0]));

const FILTERS: { id: FileFilter | 'todos'; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  ...FILE_FILTERS.map((id) => ({ id, label: FILE_FILTER_LABELS[id] })),
];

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

/** A ação primária da página: abre o fluxo "Enviar arquivo" (`?envio=1`). */
export function SendFileButton() {
  const { go } = useIngestionUrl();
  return (
    <Button
      variant="primary"
      icon={<Upload size={16} aria-hidden="true" />}
      onClick={() => go({ sending: true })}
    >
      Enviar arquivo
    </Button>
  );
}

/**
 * Operação › Backoffice › Ingestão: os arquivos recebidos, cada um com a última leitura
 * (carteiras, pendentes, não conciliadas, achados). A linha abre o arquivo; dali se vê cada
 * carteira com as conferências, as linhas e as execuções, e se reprocessa.
 */
export function IngestionCatalog({ canSend }: { canSend: boolean }) {
  const { state, go } = useIngestionUrl();
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${toFilesApiQuery(state).toString()}#${version}`, loadList);
  const refresh = () => setVersion((current) => current + 1);

  const data = remote?.status === 'ready' ? remote.data : null;

  return (
    <section className="flex flex-col gap-4" aria-label="Arquivos recebidos">
      <SearchBox
        key={state.search}
        initial={state.search}
        onSubmit={(search) => go({ search })}
        hint="Nome do arquivo, CNPJ ou nome do fundo no arquivo"
        placeholder="Ex.: FIDC HIGH, 66.940.344/0001-99"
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
              ? 'Envie o XML do administrador; o bruto fica guardado e cada fundo do arquivo vira uma carteira para conferência.'
              : 'Mude a busca ou o filtro.'}
          </EmptyState>
        ) : (
          <>
            <DataTable
              caption="Arquivos recebidos"
              rows={data.arquivos}
              getRowKey={(row) => row.id}
              selectedKey={state.fileId ?? undefined}
              onRowClick={(row) => go({ fileId: row.id })}
              columns={[
                {
                  key: 'arquivo',
                  header: 'Arquivo',
                  render: (row) => (
                    <span className="flex flex-col">
                      <span className="break-all">{row.nome}</span>
                      <span className="text-caption text-ink-mute">
                        {row.fundos.map((f) => f.nome_no_arquivo ?? f.cnpj).join(' · ') || '—'}
                      </span>
                    </span>
                  ),
                },
                {
                  key: 'data',
                  header: 'Posição',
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
                  header: 'Leitura',
                  render: (row) => {
                    const status = row.ultima_execucao?.situacao ?? null;
                    return status === 'recusada' || status === 'falhou' ? (
                      <span className="text-overdue">{label(RUN_STATUS_LABELS, status)}</span>
                    ) : (
                      label(RUN_STATUS_LABELS, status)
                    );
                  },
                },
                {
                  key: 'carteiras',
                  header: 'Carteiras',
                  numeric: true,
                  render: (row) =>
                    row.pendentes > 0 ? (
                      <span>
                        {formatNumber(row.carteiras)}{' '}
                        <span className="text-overdue">
                          ({formatNumber(row.pendentes)} pendente)
                        </span>
                      </span>
                    ) : (
                      formatNumber(row.carteiras)
                    ),
                },
                {
                  key: 'conciliacao',
                  header: 'Não conciliam',
                  numeric: true,
                  render: (row) =>
                    row.nao_conciliadas > 0 ? formatNumber(row.nao_conciliadas) : null,
                },
                {
                  key: 'achados',
                  header: 'Achados',
                  numeric: true,
                  render: (row) => (row.achados > 0 ? formatNumber(row.achados) : null),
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
        id={state.fileId}
        version={version}
        fallbackTitle={data?.arquivos.find((row) => row.id === state.fileId)?.nome}
        // Esc fecha só o que está por cima: com as linhas abertas, fecha as linhas.
        onClose={() => go(state.positionId ? { positionId: null } : { fileId: null })}
        onOpenLines={(positionId) => go({ positionId })}
        onReprocessed={refresh}
        canReprocess={canSend}
      />
      <PositionLinesModal id={state.positionId} onClose={() => go({ positionId: null })} />
      <SendFileFlow
        open={canSend && state.sending}
        onClose={() => go({ sending: false })}
        onOpenFile={(fileId) => go({ sending: false, fileId })}
        onSent={refresh}
      />
    </section>
  );
}
