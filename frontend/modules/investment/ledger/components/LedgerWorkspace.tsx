'use client';

import Link from 'next/link';
import { Plus } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Field, Select, TextArea } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { StatementEntry } from '../schemas/ledger.schemas';
import {
  getBook,
  getStatement,
  getValuation,
  listBooks,
  reverseEntry,
  runValuation,
} from '../services/ledger.service';
import { ACCOUNT_LABELS, ENTRY_KIND_LABELS, label } from '../types/ledger.types';
import { parseLedgerState, withLedgerState, type LedgerState } from '../utils/ledgerQuery';

import { BoletaFlow } from './BoletaFlow';
import { ManagerialQuota } from './ManagerialQuota';

const loadBooks = () => listBooks();
const loadStatement = (key: string) => getStatement(key.split('#')[0]);
const loadBook = (key: string) => {
  const [id, query = ''] = key.split('#')[0].split('?');
  return getBook(id, new URLSearchParams(query));
};
const loadValuation = (key: string) => {
  const [id, date] = key.split('#')[0].split('|');
  return getValuation(id, date);
};

const todayInSaoPaulo = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

function useLedgerUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const go = (change: Partial<LedgerState>) => {
    const query = withLedgerState(new URLSearchParams(params.toString()), change).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  return { params, state: parseLedgerState(params), go };
}

/** A ação primária da página: abre o fluxo "Lançar" (`?lancar=1`). */
export function PostBoletaButton() {
  const { go } = useLedgerUrl();
  return (
    <Button
      variant="primary"
      icon={<Plus size={16} aria-hidden="true" />}
      onClick={() => go({ posting: true })}
    >
      Lançar
    </Button>
  );
}

/** O resumo de um lançamento para a lista: o ativo e a quantidade, ou o valor. */
function entrySummary(entry: StatementEntry): string {
  const asset = entry.pernas.filter((leg) => leg.conta === 'ativo');
  if (entry.tipo === 'saldo_inicial') return `${formatNumber(asset.length)} ativos`;
  if (asset.length === 1) {
    const [leg] = asset;
    return `${leg.instrumento_nome ?? '—'} · ${formatNumber(leg.quantidade, 6)}`;
  }
  const quotas = entry.pernas.find((leg) => leg.conta === 'cotas');
  if (quotas) return `${formatNumber(quotas.quantidade, 6)} cotas`;
  const cash = entry.pernas.find((leg) => leg.conta === 'caixa');
  return cash ? `Caixa ${formatCurrency(cash.valor)}` : '—';
}

function EntryPanel({
  entry,
  canReverse,
  onClose,
  onReversed,
}: {
  entry: StatementEntry;
  canReverse: boolean;
  onClose: () => void;
  onReversed: () => void;
}) {
  const [reason, setReason] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const reversible =
    canReverse &&
    entry.tipo !== 'saldo_inicial' &&
    entry.tipo !== 'estorno' &&
    !entry.estornado_por;

  const run = async () => {
    setState({ busy: true, error: null });
    try {
      await reverseEntry(entry.id, reason.trim());
      setState({ busy: false, error: null });
      onReversed();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O pedido de estorno falhou.',
      });
    }
  };

  return (
    <SidePanel
      title={`${label(ENTRY_KIND_LABELS, entry.tipo)} · ${formatDate(entry.data_operacao)}`}
      open
      onClose={onClose}
      footer={
        entry.estorno_pendente ? (
          <p role="status" className="text-body-md text-ink-secondary">
            O estorno desta boleta foi pedido e espera o segundo olho de outra pessoa, em{' '}
            <Link
              className="text-primary underline-offset-2 hover:underline"
              href={`/atividades/aprovacoes?pedido=${entry.estorno_pendente}`}
            >
              Atividades › Aprovações
            </Link>
            .
          </p>
        ) : reversible ? (
          <div className="flex flex-col gap-3">
            <Field
              label="Motivo do estorno"
              hint="O pedido vai para aprovação de outra pessoa. Aprovado, anula esta boleta inteira (com a liquidação); o certo se lança de novo."
            >
              <TextArea
                rows={2}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
            {state.error ? (
              <p role="alert" className="text-body-md text-destructive">
                {state.error}
              </p>
            ) : null}
            <div className="flex justify-end">
              <Button
                variant="secondary"
                disabled={state.busy || reason.trim().length < 5}
                onClick={() => void run()}
              >
                {state.busy ? 'Pedindo…' : 'Pedir estorno'}
              </Button>
            </div>
          </div>
        ) : null
      }
    >
      <div className="flex flex-col gap-8">
        <PanelSection title="O lançamento">
          <FactList
            items={[
              ['Descrição', entry.descricao],
              [
                'Operação',
                <span key="o" className="tnum">
                  {formatDate(entry.data_operacao)}
                </span>,
              ],
              [
                'Liquidação',
                entry.data_liquidacao ? (
                  <span key="l" className="tnum">
                    {formatDate(entry.data_liquidacao)}
                  </span>
                ) : null,
              ],
              ['Origem', entry.reconstrucao ? 'Reconstrução do sistema anterior' : entry.origem],
              [
                'Documento',
                entry.documento
                  ? [entry.documento.tipo_nome, entry.documento.numero]
                      .filter(Boolean)
                      .map(String)
                      .join(' nº ')
                  : null,
              ],
              [
                'Registrado em',
                <span key="r" className="tnum">
                  {new Date(entry.registrado_em).toLocaleString('pt-BR', {
                    timeZone: 'America/Sao_Paulo',
                  })}
                </span>,
              ],
              [
                'Situação',
                entry.estornado_por
                  ? 'Estornado'
                  : entry.tipo === 'estorno'
                    ? 'Estorno de outro lançamento'
                    : 'Vale',
              ],
            ]}
          />
        </PanelSection>
        <PanelSection title="Pernas">
          <DataTable
            caption="Pernas do lançamento"
            rows={entry.pernas.map((leg, i) => ({ ...leg, key: String(i) }))}
            getRowKey={(row) => row.key}
            density="dense"
            maxHeight={360}
            emptyMessage="O estorno não tem pernas: ele anula as do original."
            columns={[
              { key: 'conta', header: 'Conta', render: (row) => label(ACCOUNT_LABELS, row.conta) },
              { key: 'ativo', header: 'Ativo', render: (row) => row.instrumento_nome },
              {
                key: 'quantidade',
                header: 'Quantidade',
                numeric: true,
                render: (row) => (row.quantidade === null ? null : formatNumber(row.quantidade, 6)),
              },
              {
                key: 'valor',
                header: 'Valor',
                numeric: true,
                render: (row) => formatCurrency(row.valor),
              },
            ]}
          />
          {entry.pernas.some((leg) => leg.nota) ? (
            <ul className="mt-3 flex flex-col gap-1 text-caption text-overdue">
              {entry.pernas
                .filter((leg) => leg.nota)
                .map((leg, i) => (
                  <li key={i}>
                    {label(ACCOUNT_LABELS, leg.conta)}: {leg.nota}
                  </li>
                ))}
            </ul>
          ) : null}
        </PanelSection>
      </div>
    </SidePanel>
  );
}

/**
 * Operação › Backoffice › Livro de transações: a carteira da classe no dia (calculada pelo
 * livro, não digitada) e o extrato. "Lançar" abre a boleta; cada lançamento abre o detalhe com
 * as pernas e o estorno.
 */
export interface LedgerPermissions {
  /** Lançar boleta (capacidade `lancar_boleta`). */
  canPost: boolean;
  /** Estornar lançamento (`estornar_lancamento`). */
  canReverse: boolean;
  /** Calcular a cota gerencial (`calcular_cota`). */
  canValue: boolean;
}

export function LedgerWorkspace({ canPost, canReverse, canValue }: LedgerPermissions) {
  const { params, state, go } = useLedgerUrl();
  const context = parseUrlContext(params);
  const [version, setVersion] = useState(0);
  const books = useRemote('livros', loadBooks);
  const list = books?.status === 'ready' ? books.data : null;
  const current = list?.find((b) => b.classe_id === state.classId) ?? list?.[0] ?? null;

  const bookQuery = new URLSearchParams();
  if (context.referenceDate) bookQuery.set('data', context.referenceDate);
  if (context.knownAt) bookQuery.set('conhecido', context.knownAt);
  const book = useRemote(
    current ? `${current.classe_id}?${bookQuery.toString()}#${version}` : null,
    loadBook
  );
  const statement = useRemote(current ? `${current.classe_id}#${version}` : null, loadStatement);
  const bookDate = book?.status === 'ready' && !book.data.antes_do_corte ? book.data.data : null;
  const valuation = useRemote(
    current && bookDate ? `${current.classe_id}|${bookDate}#${version}` : null,
    loadValuation
  );
  const [running, setRunning] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const refresh = () => setVersion((v) => v + 1);

  const calculate = async () => {
    if (!current || !bookDate) return;
    setRunning({ busy: true, error: null });
    try {
      await runValuation(current.classe_id, bookDate, context.knownAt ?? null);
      setRunning({ busy: false, error: null });
      refresh();
    } catch (error) {
      setRunning({
        busy: false,
        error: error instanceof Error ? error.message : 'O cálculo da cota falhou.',
      });
    }
  };

  if (books?.status === 'loading') return <LoadingSkeleton variant="table" rows={6} />;
  if (books?.status === 'error') return <ErrorState code={books.code}>{books.message}</ErrorState>;
  if (!list || list.length === 0 || !current) {
    return (
      <EmptyState title="Nenhum livro aberto">
        O livro de cada fundo abre no dia de corte, com o saldo inicial vindo da reconstrução.
      </EmptyState>
    );
  }

  const entries = statement?.status === 'ready' ? statement.data : [];
  const openEntry = entries.find((e) => e.id === state.entryId) ?? null;
  const view = book?.status === 'ready' ? book.data : null;

  return (
    <section className="flex flex-col gap-6" aria-label="Livro de transações">
      {list.length > 1 ? (
        <Field label="Fundo">
          <Select
            value={current.classe_id}
            onChange={(event) => go({ classId: event.target.value, entryId: null })}
          >
            {list.map((b) => (
              <option key={b.classe_id} value={b.classe_id}>
                {b.fundo_nome}
                {b.classe_nome ? ` · ${b.classe_nome}` : ''}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-heading-lg text-ink-heading">{current.fundo_nome}</h2>
          <p className="tnum text-caption text-ink-mute">
            {formatCnpj(current.fundo_cnpj)}
            {current.classe_nome ? ` · ${current.classe_nome}` : ''} · livro aberto em{' '}
            {formatDate(current.corte)}
          </p>
        </div>
      </div>

      <PanelSection
        title={view ? `Carteira do livro em ${formatDate(view.data)}` : 'Carteira do livro'}
      >
        {book?.status === 'loading' ? <LoadingSkeleton variant="table" rows={4} /> : null}
        {book?.status === 'error' ? <ErrorState code={book.code}>{book.message}</ErrorState> : null}
        {view ? (
          view.antes_do_corte ? (
            <EmptyState title="Antes do corte">
              Antes de {formatDate(view.corte)} a carteira é a reconstrução do sistema anterior
              (Backoffice › Ingestão).
            </EmptyState>
          ) : (
            <div className="flex flex-col gap-4">
              {valuation?.status === 'loading' ? (
                <LoadingSkeleton variant="table" rows={2} />
              ) : null}
              {valuation?.status === 'error' ? (
                <ErrorState code={valuation.code}>{valuation.message}</ErrorState>
              ) : null}
              {valuation?.status === 'ready' ? (
                <ManagerialQuota
                  view={valuation.data}
                  date={view.data}
                  busy={running.busy}
                  error={running.error}
                  onRun={canValue ? () => void calculate() : null}
                />
              ) : null}
              <FactList
                items={[
                  [
                    'Caixa',
                    <span key="c" className="tnum">
                      {formatCurrency(view.caixa)}
                    </span>,
                  ],
                  [
                    'A receber',
                    <span key="r" className="tnum">
                      {formatCurrency(view.a_receber)}
                    </span>,
                  ],
                  [
                    'A pagar',
                    <span key="p" className="tnum">
                      {formatCurrency(view.a_pagar)}
                    </span>,
                  ],
                  [
                    'Cotas do fundo',
                    <span key="q" className="tnum">
                      {formatNumber(view.cotas, 6)}
                    </span>,
                  ],
                  [
                    'Lançamentos',
                    <span key="l" className="tnum">
                      {formatNumber(view.lancamentos)}
                    </span>,
                  ],
                ]}
              />
              {valuation?.status === 'ready' && valuation.data ? null : (
                <DataTable
                  caption="Ativos no livro"
                  rows={view.ativos}
                  getRowKey={(row) => row.instrumento_id}
                  density="dense"
                  maxHeight={420}
                  columns={[
                    { key: 'ativo', header: 'Ativo', render: (row) => row.instrumento_nome },
                    {
                      key: 'quantidade',
                      header: 'Quantidade',
                      numeric: true,
                      render: (row) => formatNumber(row.quantidade, 6),
                    },
                    {
                      key: 'custo',
                      header: 'Custo',
                      numeric: true,
                      render: (row) => formatCurrency(row.custo),
                    },
                  ]}
                />
              )}
            </div>
          )
        ) : null}
      </PanelSection>

      <PanelSection title="Extrato">
        {statement?.status === 'loading' ? <LoadingSkeleton variant="table" rows={4} /> : null}
        {statement?.status === 'error' ? (
          <ErrorState code={statement.code}>{statement.message}</ErrorState>
        ) : null}
        {statement?.status === 'ready' ? (
          <DataTable
            caption="Extrato do livro"
            rows={entries}
            getRowKey={(row) => row.id}
            selectedKey={state.entryId ?? undefined}
            onRowClick={(row) => go({ entryId: row.id })}
            columns={[
              {
                key: 'data',
                header: 'Operação',
                numeric: true,
                render: (row) => formatDate(row.data_operacao),
              },
              { key: 'tipo', header: 'Tipo', render: (row) => label(ENTRY_KIND_LABELS, row.tipo) },
              { key: 'resumo', header: 'O quê', render: (row) => entrySummary(row) },
              { key: 'descricao', header: 'Documento', render: (row) => row.descricao },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) =>
                  row.estornado_por ? (
                    <span className="text-overdue">Estornado</span>
                  ) : row.estorno_pendente ? (
                    <span className="text-ink-secondary">Estorno pedido</span>
                  ) : row.reconstrucao ? (
                    <Pill tone="gold">reconstrução</Pill>
                  ) : null,
              },
            ]}
          />
        ) : null}
      </PanelSection>

      {openEntry ? (
        <EntryPanel
          entry={openEntry}
          canReverse={canReverse}
          onClose={() => go({ entryId: null })}
          onReversed={() => {
            go({ entryId: null });
            refresh();
          }}
        />
      ) : null}
      <BoletaFlow
        open={canPost && state.posting}
        book={current}
        today={todayInSaoPaulo()}
        onClose={() => go({ posting: false })}
        onPosted={refresh}
      />
    </section>
  );
}
