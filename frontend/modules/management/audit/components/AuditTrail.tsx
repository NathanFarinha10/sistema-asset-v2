'use client';

import { Download } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, FieldAction, Select } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { downloadCsv, toCsv } from '@/shared/lib/exportCsv';
import { downloadXlsx, fileName, xlsxSheet } from '@/shared/lib/exportXlsx';
import { useRemote } from '@/shared/lib/useRemote';
import { formatNumber } from '@/shared/utils/format';

import {
  AUDIT_KINDS,
  AUDIT_OUTCOMES,
  type AuditEvent,
  type AuditKind,
  type AuditOutcome,
} from '../schemas/audit.schemas';
import { exportAuditEvents, getAuditOptions, listAuditEvents } from '../services/audit.service';
import { auditCsvColumns, auditXlsxColumns } from '../utils/auditExport';
import {
  actorName,
  formatWhen,
  hasAuditFilters,
  KIND_LABELS,
  OUTCOME_LABELS,
  outcomeLabel,
  pageCount,
  PAGE_SIZE,
  parseAuditState,
  toAuditApiQuery,
  toAuditFilterQuery,
  withAuditState,
  type AuditState,
} from '../utils/auditQuery';

const loadEvents = (key: string) => listAuditEvents(new URLSearchParams(key));
const loadOptions = () => getAuditOptions();

function useAuditUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const go = (change: Partial<AuditState>) => {
    const query = withAuditState(new URLSearchParams(params.toString()), change).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  return { state: parseAuditState(params), go };
}

type ExportFormat = 'csv' | 'xlsx';

/** Pede à API a trilha inteira do filtro (até o limite) e entrega o arquivo. */
async function runExport(state: AuditState, format: ExportFormat): Promise<string | null> {
  const result = await exportAuditEvents(toAuditFilterQuery(state));
  const name = fileName('trilha-de-auditoria', state.from, state.to);
  if (format === 'csv') {
    downloadCsv(name, toCsv(auditCsvColumns, result.eventos));
  } else {
    await downloadXlsx(name, [
      xlsxSheet<AuditEvent>({
        name: 'Trilha',
        columns: auditXlsxColumns,
        rows: result.eventos,
        header: [['Eventos', result.eventos.length]],
      }),
    ]);
  }
  return result.truncado
    ? `O arquivo traz os ${formatNumber(result.limite)} eventos mais recentes de ${formatNumber(result.total)}. Estreite o período para ver o restante.`
    : null;
}

/**
 * Gestão › Auditoria: a trilha só de acréscimo do que cada pessoa fez no sistema (criar, alterar,
 * excluir) e dos acessos (entrada, saída, senha). Só leitura: filtra, pagina e exporta.
 */
export function AuditTrail() {
  const { state, go } = useAuditUrl();
  const events = useRemote(toAuditApiQuery(state).toString(), loadEvents);
  const options = useRemote('opcoes', loadOptions);
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [notice, setNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  const people = options?.status === 'ready' ? options.data.pessoas : [];
  const areas = options?.status === 'ready' ? options.data.areas : [];

  const exportAs = async (format: ExportFormat) => {
    setBusy(format);
    setNotice(null);
    try {
      const warning = await runExport(state, format);
      if (warning) setNotice({ tone: 'info', text: warning });
    } catch (error) {
      setNotice({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Não foi possível exportar.',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="flex flex-col gap-4" aria-label="Trilha de auditoria">
      <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="md:col-span-2 xl:col-span-4">
          <SearchBox
            key={state.search}
            initial={state.search}
            onSubmit={(search) => go({ search })}
            hint="Resumo, e-mail da pessoa ou identificador"
            placeholder="Ex.: maria@exemplo.com.br, Registrou, 3f2a…"
          />
        </div>
        <Field label="Pessoa">
          <Select
            value={state.personId ?? ''}
            onChange={(event) => go({ personId: event.target.value || null })}
          >
            <option value="">Todas</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tipo">
          <Select
            value={state.kind ?? ''}
            onChange={(event) => go({ kind: (event.target.value || null) as AuditKind | null })}
          >
            <option value="">Todos</option>
            {AUDIT_KINDS.map((id) => (
              <option key={id} value={id}>
                {KIND_LABELS[id]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Resultado">
          <Select
            value={state.outcome ?? ''}
            onChange={(event) =>
              go({ outcome: (event.target.value || null) as AuditOutcome | null })
            }
          >
            <option value="">Todos</option>
            {AUDIT_OUTCOMES.map((id) => (
              <option key={id} value={id}>
                {OUTCOME_LABELS[id]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Área">
          <Select
            value={state.area ?? ''}
            onChange={(event) => go({ area: event.target.value || null })}
          >
            <option value="">Todas</option>
            {areas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="De">
          <DateInput
            value={state.from ?? ''}
            max={state.to ?? undefined}
            onChange={(event) => go({ from: event.target.value || null })}
          />
        </Field>
        <Field label="Até">
          <DateInput
            value={state.to ?? ''}
            min={state.from ?? undefined}
            onChange={(event) => go({ to: event.target.value || null })}
          />
        </Field>
        <FieldAction className="md:col-span-2 xl:col-span-2">
          <span className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              icon={<Download size={16} aria-hidden="true" />}
              disabled={busy !== null}
              onClick={() => exportAs('xlsx')}
            >
              {busy === 'xlsx' ? 'Exportando…' : 'Exportar Excel'}
            </Button>
            <Button variant="secondary" disabled={busy !== null} onClick={() => exportAs('csv')}>
              {busy === 'csv' ? 'Exportando…' : 'Exportar CSV'}
            </Button>
            {hasAuditFilters(state) ? (
              <Button
                variant="ghost"
                onClick={() =>
                  go({
                    search: '',
                    personId: null,
                    kind: null,
                    outcome: null,
                    area: null,
                    from: null,
                    to: null,
                  })
                }
              >
                Limpar filtros
              </Button>
            ) : null}
          </span>
        </FieldAction>
      </div>

      {notice ? (
        <p
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={
            notice.tone === 'error'
              ? 'text-body-md text-overdue'
              : 'text-body-md text-ink-secondary'
          }
        >
          {notice.text}
        </p>
      ) : null}

      {events?.status === 'loading' ? <LoadingSkeleton variant="table" rows={8} /> : null}
      {events?.status === 'error' ? (
        <ErrorState code={events.code}>{events.message}</ErrorState>
      ) : null}
      {events?.status === 'ready' ? (
        events.data.eventos.length === 0 ? (
          <EmptyState title="Nenhum evento neste filtro">
            Mude o período, a pessoa ou a busca.
          </EmptyState>
        ) : (
          <>
            <DataTable
              caption="Trilha de auditoria"
              rows={events.data.eventos}
              getRowKey={(row) => row.id}
              density="dense"
              columns={[
                {
                  key: 'quando',
                  header: 'Quando',
                  numeric: true,
                  render: (row) => formatWhen(row.em),
                },
                {
                  key: 'quem',
                  header: 'Quem',
                  render: (row) => (
                    <span className="flex flex-col">
                      <span>{actorName(row)}</span>
                      {row.pessoa?.email && row.pessoa.email !== actorName(row) ? (
                        <span className="text-caption text-ink-mute">{row.pessoa.email}</span>
                      ) : null}
                    </span>
                  ),
                },
                {
                  key: 'oque',
                  header: 'O que',
                  render: (row) => (
                    <span className="flex flex-col">
                      <span>{row.resumo}</span>
                      {row.tipo === 'acao' ? (
                        <span className="tnum text-caption text-ink-mute">{row.acao}</span>
                      ) : null}
                    </span>
                  ),
                },
                {
                  key: 'onde',
                  header: 'Onde',
                  render: (row) => (
                    <span className="flex flex-col">
                      <span>{row.area_nome ?? '—'}</span>
                      {row.entidade_id ? (
                        <span className="tnum text-caption text-ink-mute">{row.entidade_id}</span>
                      ) : null}
                    </span>
                  ),
                },
                {
                  key: 'resultado',
                  header: 'Resultado',
                  render: (row) =>
                    row.resultado === 'ok' ? (
                      outcomeLabel(row.resultado)
                    ) : (
                      <Pill tone="overdue">{outcomeLabel(row.resultado)}</Pill>
                    ),
                },
                {
                  key: 'ip',
                  header: 'Origem',
                  numeric: true,
                  render: (row) => row.ip ?? '—',
                },
              ]}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="tnum text-body-md text-ink-secondary">
                {formatNumber(events.data.total)} {events.data.total === 1 ? 'evento' : 'eventos'} ·
                página {formatNumber(state.page)} de{' '}
                {formatNumber(pageCount(events.data.total, PAGE_SIZE))}
              </p>
              <span className="flex gap-2">
                <Button
                  variant="secondary"
                  disabled={state.page <= 1}
                  onClick={() => go({ page: state.page - 1 })}
                >
                  Anterior
                </Button>
                <Button
                  variant="secondary"
                  disabled={state.page >= pageCount(events.data.total, PAGE_SIZE)}
                  onClick={() => go({ page: state.page + 1 })}
                >
                  Próxima
                </Button>
              </span>
            </div>
          </>
        )
      ) : null}
    </section>
  );
}
