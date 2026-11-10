'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { AgendaOverview, Occurrence } from '../schemas/agenda.schemas';
import {
  getAgendaOptions,
  getOverview,
  listDocuments,
  listSeries,
  syncAgenda,
} from '../services/agenda.service';
import {
  monthLabel,
  monthRange,
  monthWeeks,
  parseMonth,
  shiftMonth,
  WEEKDAY_LABELS,
} from '../utils/month';

import { DocumentModal } from './DocumentModal';
import { NewObligationModal } from './NewObligationModal';
import { OCCURRENCE_STATUS, OccurrencePanel } from './OccurrencePanel';

type Mode = 'lista' | 'calendario' | 'obrigacoes' | 'documentos';
const MODES: Mode[] = ['lista', 'calendario', 'obrigacoes', 'documentos'];

const loadOptions = () => getAgendaOptions();
/** Chave: `de|ate|fundo#versão`. */
const loadOverview = (key: string) => {
  const [from, to, fundId] = key.split('#')[0].split('|');
  return getOverview({ from, to, fundId: fundId || null });
};
const loadSeries = (key: string) => listSeries(key.split('#')[0] || null);
const loadDocuments = (key: string) => listDocuments(key.split('#')[0] || null);

const SETTLEMENT_LABELS: Record<string, string> = {
  compra: 'Compra',
  venda: 'Venda',
  aplicacao: 'Aplicação',
  resgate: 'Resgate',
};

const CONTRACT_STATUS: Record<string, string> = {
  vencido: 'Vencido',
  a_vencer: 'A vencer',
  vigente: 'Vigente',
  sem_prazo: 'Prazo indeterminado',
};

function OccurrenceTable({
  rows,
  selectedId,
  onOpen,
}: {
  rows: Occurrence[];
  selectedId: string | null;
  onOpen: (id: string) => void;
}) {
  return (
    <DataTable
      caption="Vencimentos do mês"
      rows={rows}
      getRowKey={(row) => row.id}
      selectedKey={selectedId ?? undefined}
      onRowClick={(row) => onOpen(row.id)}
      columns={[
        {
          key: 'vencimento',
          header: 'Vence em',
          numeric: true,
          render: (row) => (
            <span className={row.atrasada ? 'text-overdue' : undefined}>
              {formatDate(row.vencimento)}
            </span>
          ),
        },
        {
          key: 'obrigacao',
          header: 'Obrigação',
          render: (row) => (
            <span className="flex flex-col">
              <span className="text-ink">{row.obrigacao.titulo}</span>
              <span className="text-caption text-ink-mute">{row.obrigacao.fundo_nome}</span>
            </span>
          ),
        },
        { key: 'categoria', header: 'Categoria', render: (row) => row.obrigacao.categoria_nome },
        { key: 'area', header: 'Área dona', render: (row) => row.obrigacao.area_nome },
        { key: 'regra', header: 'Repetição', render: (row) => row.obrigacao.regra.descricao },
        {
          key: 'evidencia',
          header: 'Evidência',
          numeric: true,
          render: (row) => (row.evidencias.length > 0 ? formatNumber(row.evidencias.length) : null),
        },
        {
          key: 'situacao',
          header: 'Situação',
          render: (row) => (
            <span className={row.atrasada ? 'text-overdue' : undefined}>
              {OCCURRENCE_STATUS(row)}
            </span>
          ),
        },
      ]}
    />
  );
}

/** O mês em grade: cada dia mostra o que vence e quantas liquidações há. */
function MonthGrid({
  month,
  agenda,
  onOpen,
}: {
  month: string;
  agenda: AgendaOverview;
  onOpen: (id: string) => void;
}) {
  const { from } = monthRange(month);
  const earlier = agenda.ocorrencias.filter((o) => o.vencimento < from);
  return (
    <div className="flex flex-col gap-3">
      {earlier.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-md bg-overdue-subdued px-4 py-3">
          <p className="text-body-md text-overdue">Atrasadas de meses anteriores</p>
          <ul className="flex flex-wrap gap-2">
            {earlier.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => onOpen(o.id)}
                  className="rounded-full bg-canvas px-3 py-1 text-caption text-overdue hover:opacity-80"
                >
                  <span className="tnum">{formatDate(o.vencimento)}</span> · {o.obrigacao.titulo}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] table-fixed border-collapse">
          <caption className="sr-only">Calendário de {monthLabel(month)}</caption>
          <thead>
            <tr>
              {WEEKDAY_LABELS.map((day) => (
                <th
                  key={day}
                  scope="col"
                  className="border-b border-hairline px-2 py-2 text-left text-caption font-medium text-ink-mute"
                >
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthWeeks(month).map((week, index) => (
              <tr key={index}>
                {week.map((day, column) => {
                  const due = day ? agenda.ocorrencias.filter((o) => o.vencimento === day) : [];
                  const settlements = day ? agenda.liquidacoes.filter((s) => s.data === day) : [];
                  return (
                    <td
                      key={day ?? `vazio-${column}`}
                      className={cn(
                        'h-24 border border-hairline p-1.5 align-top',
                        !day && 'bg-canvas-soft',
                        day === agenda.hoje && 'bg-primary-subdued'
                      )}
                    >
                      {day ? (
                        <div className="flex flex-col gap-1">
                          <span
                            className={cn(
                              'tnum text-caption',
                              day === agenda.hoje ? 'font-medium text-primary' : 'text-ink-mute'
                            )}
                            aria-current={day === agenda.hoje ? 'date' : undefined}
                          >
                            {Number(day.slice(8))}
                          </span>
                          {due.map((o) => (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => onOpen(o.id)}
                              title={`${o.obrigacao.titulo} — ${o.obrigacao.fundo_nome ?? ''}`}
                              className={cn(
                                'truncate rounded px-1.5 py-0.5 text-left text-caption hover:opacity-80',
                                o.atrasada
                                  ? 'bg-overdue-subdued text-overdue'
                                  : o.situacao === 'pendente'
                                    ? 'bg-gold-subdued text-gold-ink'
                                    : 'bg-canvas-soft text-ink-mute line-through'
                              )}
                            >
                              {o.obrigacao.titulo}
                            </button>
                          ))}
                          {settlements.length > 0 ? (
                            <span className="tnum text-caption text-ink-mute">
                              {formatNumber(settlements.length)} liquidação(ões)
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export interface AgendaWorkspaceProps {
  /** Hoje em São Paulo (AAAA-MM-DD), para abrir no mês corrente. */
  today: string;
  /** Criar e encerrar obrigação, cumprir, cancelar e guardar documento (`gerir_agenda`). */
  canManage: boolean;
}

/**
 * Atividades › Agenda: o que vence ou acontece no mês (obrigações, contratos a vencer e
 * liquidações do livro), em lista ou calendário; as obrigações cadastradas; os documentos.
 */
export function AgendaWorkspace({ today, canManage }: AgendaWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const month = parseMonth(params.get('mes'), today);
  const requested = params.get('modo');
  const mode: Mode = MODES.find((m) => m === requested) ?? 'lista';
  const fundId = params.get('fundo') ?? '';
  const occurrenceId = params.get('ocorrencia');
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<'obrigacao' | 'documento' | 'evidencia' | null>(null);
  const [sync, setSync] = useState<{ busy: boolean; message: string | null; error: boolean }>({
    busy: false,
    message: null,
    error: false,
  });

  const range = monthRange(month);
  const byMonth = mode === 'lista' || mode === 'calendario';
  const options = useRemote('opcoes', loadOptions);
  const overview = useRemote(`${range.from}|${range.to}|${fundId}#${version}`, loadOverview);
  const series = useRemote(mode === 'obrigacoes' ? `${fundId}#${version}` : null, loadSeries);
  const documents = useRemote(mode === 'documentos' ? `${fundId}#${version}` : null, loadDocuments);

  const go = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(change)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const reload = () => setVersion((v) => v + 1);
  const runSync = async () => {
    setSync({ busy: true, message: null, error: false });
    try {
      const result = await syncAgenda();
      setSync({
        busy: false,
        error: false,
        message: `${formatNumber(result.created)} vencimento(s) criado(s) e ${formatNumber(result.opened)} atividade(s) aberta(s) na fila.`,
      });
      reload();
    } catch (error) {
      setSync({
        busy: false,
        error: true,
        message: error instanceof Error ? error.message : 'A sincronização falhou.',
      });
    }
  };

  const ready = options?.status === 'ready' ? options.data : null;
  const agenda = overview?.status === 'ready' ? overview.data : null;
  const selected = agenda?.ocorrencias.find((o) => o.id === occurrenceId) ?? null;
  const evidenceType = selected
    ? (ready?.categorias.find((c) => c.codigo === selected.obrigacao.categoria)?.evidencia ?? '')
    : '';

  return (
    <section className="flex flex-col gap-4" aria-label="Agenda">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-4">
          <FilterChips<Mode>
            label="Mostrar"
            value={mode}
            onChange={(next) => go({ modo: next === 'lista' ? null : next, ocorrencia: null })}
            options={[
              { id: 'lista', label: 'Lista', count: null },
              { id: 'calendario', label: 'Calendário', count: null },
              { id: 'obrigacoes', label: 'Obrigações', count: null },
              { id: 'documentos', label: 'Documentos', count: null },
            ]}
          />
          <Field label="Fundo" className="w-64">
            <Select value={fundId} onChange={(event) => go({ fundo: event.target.value || null })}>
              <option value="">Todos os fundos</option>
              {(ready?.fundos ?? []).map((fund) => (
                <option key={fund.id} value={fund.id}>
                  {fund.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" disabled={sync.busy} onClick={() => void runSync()}>
              {sync.busy ? 'Sincronizando…' : 'Sincronizar'}
            </Button>
            <Button disabled={!ready} onClick={() => setDialog('documento')}>
              Guardar documento
            </Button>
            <Button variant="primary" disabled={!ready} onClick={() => setDialog('obrigacao')}>
              Nova obrigação
            </Button>
          </div>
        ) : null}
      </div>
      {sync.message ? (
        <p
          role={sync.error ? 'alert' : 'status'}
          className={cn('text-body-md', sync.error ? 'text-destructive' : 'text-ink-secondary')}
        >
          {sync.message}
        </p>
      ) : null}

      {byMonth ? (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            aria-label="Mês anterior"
            icon={<ChevronLeft size={16} />}
            onClick={() => go({ mes: shiftMonth(month, -1) })}
          />
          <h2 className="tnum min-w-44 text-center text-heading-lg text-ink-heading">
            {monthLabel(month)}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Próximo mês"
            icon={<ChevronRight size={16} />}
            onClick={() => go({ mes: shiftMonth(month, 1) })}
          />
          {month !== today.slice(0, 7) ? (
            <Button variant="ghost" size="sm" onClick={() => go({ mes: null })}>
              Hoje
            </Button>
          ) : null}
        </div>
      ) : null}

      {byMonth && overview?.status === 'loading' ? (
        <LoadingSkeleton variant="table" rows={6} />
      ) : null}
      {byMonth && overview?.status === 'error' ? (
        <ErrorState code={overview.code}>{overview.message}</ErrorState>
      ) : null}

      {mode === 'lista' && agenda ? (
        <>
          {agenda.ocorrencias.length === 0 ? (
            <EmptyState title="Nada vence neste mês">
              As obrigações cadastradas criam os vencimentos pela regra; o que estiver atrasado de
              outros meses aparece aqui também.
            </EmptyState>
          ) : (
            <OccurrenceTable
              rows={agenda.ocorrencias}
              selectedId={occurrenceId}
              onOpen={(id) => go({ ocorrencia: id })}
            />
          )}
          {agenda.contratos.length > 0 ? (
            <Card
              title="Contratos a vencer"
              description="Vencidos ou que vencem nos próximos 60 dias: o prazo para renegociar."
            >
              <DataTable
                caption="Contratos a vencer"
                rows={agenda.contratos}
                getRowKey={(row) => row.id}
                maxHeight={280}
                columns={[
                  {
                    key: 'contrato',
                    header: 'Contrato',
                    render: (row) => (
                      <span className="flex flex-col">
                        <span className="text-ink">{row.titulo}</span>
                        <span className="text-caption text-ink-mute">
                          {[row.tipo_nome, row.contraparte, row.fundo_nome]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    ),
                  },
                  {
                    key: 'fim',
                    header: 'Fim da vigência',
                    numeric: true,
                    render: (row) => formatDate(row.vigencia_fim),
                  },
                  {
                    key: 'dias',
                    header: 'Dias',
                    numeric: true,
                    render: (row) => (row.dias === null ? null : formatNumber(row.dias)),
                  },
                  {
                    key: 'situacao',
                    header: 'Situação',
                    render: (row) => (
                      <span className={row.situacao === 'vencido' ? 'text-overdue' : undefined}>
                        {CONTRACT_STATUS[row.situacao] ?? row.situacao}
                      </span>
                    ),
                  },
                ]}
              />
            </Card>
          ) : null}
          {agenda.liquidacoes.length > 0 ? (
            <Card
              title="Liquidações do livro"
              description="As boletas do livro de transações que liquidam neste mês."
            >
              <DataTable
                caption="Liquidações do livro"
                rows={agenda.liquidacoes}
                getRowKey={(row) => row.id}
                maxHeight={280}
                columns={[
                  {
                    key: 'data',
                    header: 'Liquida em',
                    numeric: true,
                    render: (row) => formatDate(row.data),
                  },
                  {
                    key: 'tipo',
                    header: 'Tipo',
                    render: (row) => SETTLEMENT_LABELS[row.tipo] ?? row.tipo,
                  },
                  { key: 'descricao', header: 'Lançamento', render: (row) => row.descricao },
                  { key: 'fundo', header: 'Fundo', render: (row) => row.fundo_nome },
                ]}
              />
            </Card>
          ) : null}
        </>
      ) : null}

      {mode === 'calendario' && agenda ? (
        <MonthGrid month={month} agenda={agenda} onOpen={(id) => go({ ocorrencia: id })} />
      ) : null}

      {mode === 'obrigacoes' ? (
        <>
          {series?.status === 'loading' ? <LoadingSkeleton variant="table" rows={5} /> : null}
          {series?.status === 'error' ? (
            <ErrorState code={series.code}>{series.message}</ErrorState>
          ) : null}
          {series?.status === 'ready' ? (
            series.data.length === 0 ? (
              <EmptyState title="Nenhuma obrigação cadastrada">
                Crie a obrigação do fundo com a regra de repetição; os vencimentos nascem dela.
              </EmptyState>
            ) : (
              <DataTable
                caption="Obrigações cadastradas"
                rows={series.data}
                getRowKey={(row) => row.id}
                columns={[
                  {
                    key: 'obrigacao',
                    header: 'Obrigação',
                    render: (row) => (
                      <span className="flex flex-col">
                        <span className="text-ink">{row.titulo}</span>
                        <span className="text-caption text-ink-mute">{row.fundo_nome}</span>
                      </span>
                    ),
                  },
                  { key: 'categoria', header: 'Categoria', render: (row) => row.categoria_nome },
                  { key: 'regra', header: 'Repetição', render: (row) => row.regra.descricao },
                  {
                    key: 'inicio',
                    header: 'Primeiro vencimento',
                    numeric: true,
                    render: (row) => formatDate(row.inicio),
                  },
                  { key: 'area', header: 'Área dona', render: (row) => row.area_nome },
                  {
                    key: 'pendentes',
                    header: 'Pendentes',
                    numeric: true,
                    render: (row) => formatNumber(row.pendentes),
                  },
                  {
                    key: 'situacao',
                    header: 'Situação',
                    render: (row) => (row.encerrada_em ? 'Encerrada' : 'Ativa'),
                  },
                ]}
              />
            )
          ) : null}
        </>
      ) : null}

      {mode === 'documentos' ? (
        <>
          {documents?.status === 'loading' ? <LoadingSkeleton variant="table" rows={5} /> : null}
          {documents?.status === 'error' ? (
            <ErrorState code={documents.code}>{documents.message}</ErrorState>
          ) : null}
          {documents?.status === 'ready' ? (
            documents.data.length === 0 ? (
              <EmptyState title="Nenhum documento guardado">
                Contratos, atas, pareceres, informes e comunicados do fundo ficam aqui; ligados a um
                vencimento, são a evidência dele.
              </EmptyState>
            ) : (
              <DataTable
                caption="Documentos do fundo"
                rows={documents.data}
                getRowKey={(row) => row.id}
                columns={[
                  {
                    key: 'data',
                    header: 'Data',
                    numeric: true,
                    render: (row) => formatDate(row.data_ref),
                  },
                  {
                    key: 'documento',
                    header: 'Documento',
                    render: (row) => (
                      <span className="flex flex-col">
                        <span className="text-ink">{row.titulo}</span>
                        <span className="text-caption text-ink-mute">
                          {[row.tipo_nome, row.contraparte, row.fundo_nome]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    ),
                  },
                  {
                    key: 'vigencia',
                    header: 'Vigência até',
                    numeric: true,
                    render: (row) => (row.vigencia_fim ? formatDate(row.vigencia_fim) : null),
                  },
                  {
                    key: 'protocolo',
                    header: 'Protocolo',
                    numeric: true,
                    render: (row) => row.protocolo,
                  },
                  {
                    key: 'arquivo',
                    header: 'Arquivo',
                    render: (row) => row.arquivo?.nome ?? null,
                  },
                  {
                    key: 'evidencia',
                    header: 'Evidência',
                    render: (row) => (row.ocorrencia_id ? 'Sim' : null),
                  },
                  { key: 'por', header: 'Guardado por', render: (row) => row.guardado_por },
                ]}
              />
            )
          ) : null}
        </>
      ) : null}

      {selected ? (
        <OccurrencePanel
          key={`${selected.id}|${selected.situacao}|${selected.evidencias.length}`}
          occurrence={selected}
          canManage={canManage}
          onClose={() => go({ ocorrencia: null })}
          onChanged={reload}
          onAttach={() => setDialog('evidencia')}
        />
      ) : null}
      {dialog === 'obrigacao' && ready ? (
        <NewObligationModal
          options={ready}
          defaultFundId={fundId || null}
          onClose={() => setDialog(null)}
          onCreated={() => {
            setDialog(null);
            reload();
          }}
        />
      ) : null}
      {(dialog === 'documento' || (dialog === 'evidencia' && selected)) && ready ? (
        <DocumentModal
          options={ready}
          today={today}
          defaultFundId={fundId || null}
          evidenceOf={
            dialog === 'evidencia' && selected
              ? {
                  occurrenceId: selected.id,
                  fundId: selected.obrigacao.fundo_id,
                  label: `${selected.obrigacao.titulo} · vence em ${formatDate(selected.vencimento)}`,
                  suggestedType: evidenceType,
                }
              : undefined
          }
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            reload();
          }}
        />
      ) : null}
    </section>
  );
}
