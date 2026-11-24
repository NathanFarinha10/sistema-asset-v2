'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker } from '@/shared/components/ui/SearchPicker';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { TimeSeriesChart } from '@/shared/components/ui/TimeSeriesChart';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import {
  formatCurrency,
  formatDate,
  formatMillions,
  formatNumber,
  formatPercent,
} from '@/shared/utils/format';

import type { EquityBook, Scenario } from '../schemas/equity.schemas';
import {
  createBook,
  endBook,
  getBook,
  listBooks,
  listEquityProjects,
  updateBook,
} from '../services/equity.service';
import {
  emptyAllocation,
  formatMonth,
  formatPoints,
  monthPoints,
  phaseLabel,
  SCENARIO_LABELS,
  scenarioOf,
  toBookPayload,
  type AllocationDraft,
} from '../utils/equityView';

import { useEquityQuery } from './EquityDashboard';

const mi = (value: number, digits: number) => `${formatNumber(value / 1_000_000, digits)} mi`;

/** Os loaders são estáveis (fora do componente): tudo o que define o recurso cabe na chave. */
const loadProjects = () => listEquityProjects();
const loadBooks = (key: string) => listBooks(new URLSearchParams(key.split('#')[0]));
const loadBook = (key: string) => {
  const [head, text = ''] = key.split('?');
  return getBook(head.split('#')[0], new URLSearchParams(text));
};

/** O book aberto vem da URL (`?book=`), como o instrumento do Cadastro: dá para mandar o link. */
function useOpenBook(): [string | null, (id: string | null) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const open = params.get('book');
  const set = (id: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (id) next.set('book', id);
    else next.delete('book');
    const text = next.toString();
    router.replace(text ? `?${text}` : '?', { scroll: false });
  };
  return [open, set];
}

/* ------------------------------------------- o editor do book ------------------------------------------- */

function BookEditor({
  book,
  onClose,
  onSaved,
}: {
  book: EquityBook | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const projects = useRemote('projects', loadProjects);
  const [name, setName] = useState(book?.nome ?? '');
  const [notes, setNotes] = useState(book?.observacoes ?? '');
  const [rows, setRows] = useState<AllocationDraft[]>(() =>
    book && book.alocacoes.length > 0
      ? book.alocacoes.map((a) => ({
          project: { id: a.empreendimento_id, label: a.nome, detail: null },
          stake: String(a.fatia).replace('.', ','),
        }))
      : [emptyAllocation()]
  );
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const options = projects?.status === 'ready' ? projects.data : [];
  const search = async (term: string) => {
    const wanted = term.trim().toLowerCase();
    return options
      .filter((p) => p.nome.toLowerCase().includes(wanted))
      .map((p) => ({ id: p.id, label: p.nome, detail: null }));
  };
  const change = (index: number, patch: Partial<AllocationDraft>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const submit = async () => {
    const checked = toBookPayload(name, notes, rows);
    if (!checked.ok) {
      setState({ busy: false, error: checked.message });
      return;
    }
    setState({ busy: true, error: null });
    try {
      if (book) {
        await updateBook(book.id, checked.payload);
        onSaved(book.id);
      } else {
        onSaved(await createBook(checked.payload));
      }
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O book não foi salvo.',
      });
    }
  };

  return (
    <Modal
      open
      title={book ? 'Editar book' : 'Novo book'}
      subtitle="Um book é um cenário de alocação sobre os fluxos dos empreendimentos, uma fatia de cada. Não é posição: não tem valor, caixa nem aporte. A lista abaixo substitui a que valia; a anterior fica no histórico."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nome do book">
            <TextInput value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Observações" className="sm:col-span-2">
            <TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>

        <div className="flex flex-col gap-3">
          {rows.map((row, index) => (
            <fieldset
              key={index}
              className="grid grid-cols-1 items-end gap-3 rounded-lg border border-hairline p-3 sm:grid-cols-[1fr_8rem_auto]"
            >
              <legend className="px-1 text-caption text-ink-mute">
                Empreendimento {index + 1}
              </legend>
              <div className="flex flex-col gap-1.5">
                <span className="text-body-md font-medium text-ink-secondary">Empreendimento</span>
                <SearchPicker
                  label="Buscar o empreendimento"
                  placeholder="Nome do empreendimento"
                  value={row.project}
                  search={search}
                  emptyMessage="Nenhum empreendimento com fluxo importado com esse nome."
                  onChange={(project) => change(index, { project })}
                />
              </div>
              <Field label="Fatia (%)">
                <TextInput
                  className="tnum"
                  inputMode="decimal"
                  value={row.stake}
                  onChange={(e) => change(index, { stake: e.target.value })}
                />
              </Field>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Tirar o empreendimento ${index + 1}`}
                onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
              >
                Tirar
              </Button>
            </fieldset>
          ))}
          <div>
            <Button size="sm" onClick={() => setRows((current) => [...current, emptyAllocation()])}>
              Acrescentar empreendimento
            </Button>
          </div>
        </div>
        <p className="text-caption text-ink-mute">
          A fatia vai de 0 (exclusivo) a 100% e multiplica o fluxo de cada mês. O empreendimento
          precisa ter fluxo importado.
        </p>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------- o book aberto ------------------------------------------- */

function BookDetail({
  id,
  canManage,
  onChanged,
  onClosed,
}: {
  id: string;
  canManage: boolean;
  onChanged: () => void;
  onClosed: () => void;
}) {
  const query = useEquityQuery();
  const [version, setVersion] = useState(0);
  const [scenario, setScenario] = useState<Scenario>('apos');
  const [editing, setEditing] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [endError, setEndError] = useState<string | null>(null);
  const remote = useRemote(`${id}#${version}?${query}`, loadBook);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={3} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const book = remote.data;
  const result = book.resultado;
  const s = result ? scenarioOf(result.resumo, scenario) : null;

  const end = async () => {
    if (!confirmEnd) {
      setConfirmEnd(true);
      return;
    }
    try {
      await endBook(id);
      onChanged();
      onClosed();
    } catch (error) {
      setConfirmEnd(false);
      setEndError(error instanceof Error ? error.message : 'O book não foi encerrado.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-heading-lg text-ink-heading">{book.nome}</h3>
          <p className="text-body-md text-ink-mute">
            Cenário de alocação, vigente desde {formatDate(book.vigente_desde)}.
            {book.observacoes ? ` ${book.observacoes}` : ''}
          </p>
        </div>
        {canManage ? (
          <div className="flex items-center gap-2">
            <Button
              variant={confirmEnd ? 'destructive' : 'ghost'}
              size="sm"
              onClick={() => void end()}
            >
              {confirmEnd ? 'Confirmar: encerrar o book' : 'Encerrar'}
            </Button>
            <Button variant="primary" size="sm" onClick={() => setEditing(true)}>
              Editar
            </Button>
          </div>
        ) : null}
      </div>
      {endError ? (
        <p role="alert" className="text-body-md text-destructive">
          {endError}
        </p>
      ) : null}

      {!result || !s ? (
        <EmptyState title="Book sem empreendimentos">
          Acrescente empreendimentos e as fatias para ver o capital, o resultado e a obra do
          cenário.
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Cenário">
            <span className="micro-cap text-ink-mute">Cenário</span>
            {(Object.keys(SCENARIO_LABELS) as Scenario[]).map((id2) => (
              <Button
                key={id2}
                size="sm"
                variant={scenario === id2 ? 'secondary' : 'ghost'}
                aria-pressed={scenario === id2}
                onClick={() => setScenario(id2)}
              >
                {SCENARIO_LABELS[id2]}
              </Button>
            ))}
          </div>
          <FiguresBand
            figures={[
              {
                label: 'Capital exigido',
                value: formatMillions(s.peak),
                status: 'estimated',
                context: `Pico em ${formatMonth(s.peakMonth)}: o pior ponto da curva somada`,
              },
              {
                label: 'Resultado projetado',
                value: formatMillions(s.result),
                status: 'estimated',
                context: SCENARIO_LABELS[scenario],
              },
              {
                label: 'TIR do book',
                value: formatPercent(s.irr, 1),
                status: 'estimated',
                context: `Payback ${formatMonth(s.breakeven)}`,
              },
              {
                label: 'VGV alocado',
                value: formatMillions(result.vgv_alocado),
                context: `${formatNumber(result.unidades_alocadas, 0)} unidades alocadas`,
              },
            ]}
          />
          <p className="text-caption text-ink-mute">
            O book soma os fluxos mês a mês, nunca as métricas: o capital exigido é o pior ponto da
            curva somada, e não a soma dos piores meses de cada projeto. O financiamento custou{' '}
            {formatCurrency(result.resumo.custo_do_financiamento)} de resultado e poupou{' '}
            {formatCurrency(result.resumo.capital_poupado)} de capital próprio.
          </p>

          <Card title="Caixa consolidado do book" description={SCENARIO_LABELS[scenario]}>
            <TimeSeriesChart
              points={monthPoints(result.fluxo_mensal, (p) =>
                scenario === 'apos' ? p.acumulado_apos : p.acumulado_antes
              )}
              label={`Caixa acumulado do book, ${SCENARIO_LABELS[scenario].toLowerCase()}`}
              formatTick={(value, decimals) => mi(value, decimals)}
              formatValue={(value) => formatCurrency(value)}
              valueLabel="Caixa acumulado"
            />
          </Card>

          <Card title="Empreendimentos do book">
            <DataTable
              caption="Empreendimentos do book e o que cada um pesa"
              rows={result.itens}
              getRowKey={(row) => row.empreendimento_id}
              columns={[
                { key: 'nome', header: 'Empreendimento', render: (row) => row.nome },
                { key: 'fase', header: 'Fase', render: (row) => phaseLabel(row.fase) },
                {
                  key: 'fatia',
                  header: 'Fatia',
                  numeric: true,
                  render: (row) => formatPoints(row.fatia, 2),
                },
                {
                  key: 'vgv',
                  header: 'VGV alocado',
                  numeric: true,
                  render: (row) => formatCurrency(row.vgv_alocado),
                },
                {
                  key: 'capital',
                  header: 'Capital exigido',
                  numeric: true,
                  render: (row) =>
                    row.cenarios ? formatCurrency(row.cenarios[scenario].capital_exigido) : '—',
                },
                {
                  key: 'resultado',
                  header: 'Resultado',
                  numeric: true,
                  render: (row) =>
                    row.cenarios ? formatCurrency(row.cenarios[scenario].resultado) : '—',
                },
                {
                  key: 'tir',
                  header: 'TIR',
                  numeric: true,
                  render: (row) =>
                    row.cenarios ? formatPercent(row.cenarios[scenario].tir, 1) : '—',
                },
                {
                  key: 'payback',
                  header: 'Payback',
                  numeric: true,
                  render: (row) =>
                    row.cenarios ? formatMonth(row.cenarios[scenario].payback) : '—',
                },
              ]}
            />
          </Card>

          <Card
            title="Obra do book"
            description={`A obra de cada projeto na fatia alocada, no calendário: ${formatMillions(result.obra.total)} entre ${formatMonth(result.obra.inicio)} e ${formatMonth(result.obra.fim)}, com pico de ${formatMillions(result.obra.pico?.valor ?? null)} em ${formatMonth(result.obra.pico?.mes ?? null)}. ${formatPoints(result.obra.executado_pct)} já executado.`}
          >
            <TimeSeriesChart
              points={monthPoints(result.obra.pontos, (p) => p.pct)}
              label="Obra executada do book, em % do total"
              formatTick={(value, decimals) => `${formatNumber(value, decimals)}%`}
              formatValue={(value) => `${formatNumber(value, 1)}%`}
              valueLabel="Obra executada"
            />
            {result.obra.projetos_pelo_custo_cheio.length > 0 ? (
              <p className="mt-2 text-caption text-ink-mute">
                Pelo custo cheio (sem as parcelas lançadas):{' '}
                {result.obra.projetos_pelo_custo_cheio.join(', ')}.
              </p>
            ) : null}
          </Card>

          <Card
            title="Linha do tempo"
            description="Obra, marcos e financiamento de cada projeto. O desligamento é a última amortização."
          >
            <DataTable
              caption="Linha do tempo dos projetos do book"
              rows={result.linha_do_tempo}
              getRowKey={(row) => row.empreendimento_id}
              columns={[
                { key: 'nome', header: 'Projeto', render: (row) => row.nome },
                {
                  key: 'obra',
                  header: 'Obra',
                  numeric: true,
                  render: (row) => `${formatMonth(row.obra_inicio)} a ${formatMonth(row.obra_fim)}`,
                },
                {
                  key: 'entrega',
                  header: 'Entrega',
                  numeric: true,
                  render: (row) => formatMonth(row.entrega),
                },
                {
                  key: 'fin',
                  header: 'Financiamento',
                  numeric: true,
                  render: (row) =>
                    row.financiamento_inicio
                      ? `${formatMonth(row.financiamento_inicio)} a ${formatMonth(row.financiamento_fim)}`
                      : '—',
                },
                {
                  key: 'desl',
                  header: 'Desligamento',
                  numeric: true,
                  render: (row) => formatMonth(row.desligamento),
                },
              ]}
            />
          </Card>
        </>
      )}

      {book.historico.length > 1 ? (
        <Card title="Histórico do book">
          <DataTable
            caption="Versões do book"
            rows={book.historico}
            getRowKey={(row) => row.id}
            columns={[
              {
                key: 'desde',
                header: 'Vale desde',
                numeric: true,
                render: (row) => formatDate(row.vigente_desde),
              },
              { key: 'nome', header: 'Nome', render: (row) => row.nome },
              {
                key: 'qtd',
                header: 'Empreendimentos',
                numeric: true,
                render: (row) => formatNumber(row.empreendimentos),
              },
              { key: 'por', header: 'Registrado por', render: (row) => row.registrado_por },
            ]}
          />
        </Card>
      ) : null}

      {editing ? (
        <BookEditor
          book={book}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setVersion((v) => v + 1);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}

/* --------------------------------------------- a página --------------------------------------------- */

/**
 * Operação › Monitoramento › Real Estate Equity › Books (pacote real-estate-equity, regra 1.8): os cenários de
 * alocação. A lista à esquerda e o book aberto à direita (`?book=`). Só se acrescenta: editar
 * guarda a versão anterior, e encerrar fecha a vigência (o sistema anterior excluía).
 */
export function EquityBooks({ canManage }: { canManage: boolean }) {
  const query = useEquityQuery();
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useOpenBook();
  const [creating, setCreating] = useState(false);
  const remote = useRemote(`${query}#${version}`, loadBooks);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={3} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const books = remote.data;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside className="flex flex-col gap-3">
        {canManage ? (
          <Button size="sm" onClick={() => setCreating(true)}>
            Novo book
          </Button>
        ) : null}
        {books.length === 0 ? (
          <EmptyState title="Nenhum book">
            Um book soma os fluxos de empreendimentos, uma fatia de cada.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Books">
            {books.map((book) => (
              <li key={book.id}>
                <button
                  type="button"
                  aria-current={open === book.id ? 'true' : undefined}
                  onClick={() => setOpen(book.id)}
                  className={cn(
                    'flex w-full cursor-pointer flex-col gap-0.5 rounded-lg border px-4 py-3 text-left transition-colors',
                    open === book.id
                      ? 'border-primary bg-primary-subdued'
                      : 'border-hairline bg-canvas hover:bg-canvas-soft'
                  )}
                >
                  <span className="text-body-md font-medium text-ink-heading">{book.nome}</span>
                  <span className="tnum text-caption text-ink-mute">
                    {formatNumber(book.empreendimentos)} empreendimentos · desde{' '}
                    {formatDate(book.vigente_desde)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <div className="min-w-0">
        {open ? (
          <BookDetail
            key={open}
            id={open}
            canManage={canManage}
            onChanged={() => setVersion((v) => v + 1)}
            onClosed={() => setOpen(null)}
          />
        ) : (
          <EmptyState title="Escolha um book">
            O book mostra o capital exigido, o resultado, a obra e a linha do tempo do cenário.
          </EmptyState>
        )}
      </div>

      {creating ? (
        <BookEditor
          book={null}
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            setVersion((v) => v + 1);
            setOpen(id);
          }}
        />
      ) : null}
    </div>
  );
}
