'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { todayIso } from '@/shared/lib/urlContext';
import { saveBlob } from '@/shared/utils/file';
import { formatDate } from '@/shared/utils/format';

import type { HistoryEntry } from '../schemas/agenda.schemas';
import { downloadDocument, getAgendaOptions, getFundHistory } from '../services/agenda.service';
import {
  HISTORY_FILTER_LABELS,
  HISTORY_FILTERS,
  HISTORY_KIND_LABELS,
  HISTORY_STATUS_LABELS,
  historyStatusTone,
  matchesHistoryFilter,
  type HistoryFilter,
} from '../utils/historyView';

import { DocumentModal } from './DocumentModal';

/** Chave: `fundo#versão` (a versão muda quando um documento é guardado). */
const loadHistory = (key: string) => getFundHistory(key.split('#')[0]);
const loadOptions = () => getAgendaOptions();

const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

function DownloadButton({ entry }: { entry: HistoryEntry }) {
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const download = async () => {
    setState({ busy: true, error: null });
    try {
      saveBlob(await downloadDocument(entry.id), entry.arquivo?.nome ?? 'documento');
      setState({ busy: false, error: null });
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O arquivo não foi baixado.',
      });
    }
  };
  return (
    <span className="flex flex-col items-start gap-1">
      <Button
        size="sm"
        variant="ghost"
        disabled={state.busy}
        aria-label={`Baixar ${entry.titulo}`}
        onClick={() => void download()}
      >
        Baixar
      </Button>
      {state.error ? (
        <span role="alert" className="text-caption text-destructive">
          {state.error}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Gestão › Fundos › Governança › Histórico: tudo que já aconteceu no fundo, do mais recente para o
 * mais antigo. Os documentos aparecem todos (regulamentos de todas as versões, contratos vencidos,
 * fatos relevantes, relatórios gerenciais, os retirados), cada um com a situação de hoje; no
 * Cadastro fica só o que vale. Entram também os vencimentos da agenda que já passaram (finalizados,
 * cancelados e atrasados) e a vida dos eventos (criado, encerrado).
 */
export function FundHistory({
  fundId,
  canManage = false,
}: {
  fundId: string;
  /** Guardar documento do fundo (`gerir_agenda`). */
  canManage?: boolean;
}) {
  const [filter, setFilter] = useState<HistoryFilter>('todos');
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const remote = useRemote(`${fundId}#${version}`, loadHistory);
  const options = useRemote(canManage ? 'opcoes' : null, loadOptions);

  if (remote?.status === 'loading') return <LoadingSkeleton variant="table" rows={6} />;
  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return null;

  const rows = remote.data.filter((entry) => matchesHistoryFilter(entry, filter));
  return (
    <section className="flex flex-col gap-4" aria-label="Histórico do fundo">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FilterChips<HistoryFilter>
          label="Mostrar"
          value={filter}
          onChange={setFilter}
          options={HISTORY_FILTERS.map((id) => ({ id, label: HISTORY_FILTER_LABELS[id] }))}
        />
        {canManage ? (
          <Button
            variant="primary"
            disabled={options?.status !== 'ready'}
            onClick={() => setAdding(true)}
          >
            Guardar documento
          </Button>
        ) : null}
      </div>
      {remote.data.length === 0 ? (
        <EmptyState title="Nada no histórico ainda">
          Os documentos guardados no Cadastro, os eventos da agenda e os vencimentos que já passaram
          aparecem aqui.
        </EmptyState>
      ) : (
        <DataTable
          caption="Histórico do fundo"
          rows={rows}
          getRowKey={(row) => row.id}
          maxHeight="none"
          emptyMessage="Nada neste filtro."
          columns={[
            {
              key: 'data',
              header: 'Data',
              numeric: true,
              render: (row) => formatDate(row.data),
            },
            {
              key: 'registro',
              header: 'Registro',
              render: (row) => HISTORY_KIND_LABELS[row.tipo],
            },
            {
              key: 'descricao',
              header: 'Descrição',
              render: (row) => (
                <span className="flex flex-col">
                  <span className="text-ink">{row.titulo}</span>
                  {row.detalhe ? (
                    <span className="text-caption text-ink-mute">{row.detalhe}</span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'situacao',
              header: 'Situação',
              render: (row) => (
                <span className="flex flex-col items-start gap-1">
                  <Pill tone={historyStatusTone(row.situacao)}>
                    {HISTORY_STATUS_LABELS[row.situacao] ?? row.situacao}
                  </Pill>
                  {row.validade ? (
                    <span className="tnum text-caption text-ink-mute">
                      validade {formatDate(row.validade)}
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'quem',
              header: 'Registrado por',
              render: (row) =>
                row.responsavel || row.registrado_em ? (
                  <span className="flex flex-col">
                    <span>{row.responsavel ?? 'Sistema'}</span>
                    {row.registrado_em ? (
                      <span className="tnum text-caption text-ink-mute">
                        {instant(row.registrado_em)}
                      </span>
                    ) : null}
                  </span>
                ) : null,
            },
            { key: 'observacao', header: 'Observação', render: (row) => row.observacao },
            {
              key: 'arquivo',
              header: 'Arquivo',
              render: (row) => (row.arquivo ? <DownloadButton entry={row} /> : null),
            },
          ]}
        />
      )}
      {adding && options?.status === 'ready' ? (
        <DocumentModal
          options={options.data}
          today={todayIso()}
          defaultFundId={fundId}
          fundLocked
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
    </section>
  );
}
