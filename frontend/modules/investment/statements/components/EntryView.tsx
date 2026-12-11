'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { Balance, Entry, StatementKind, StatementLine } from '../schemas/statements.schemas';
import {
  closeEntry,
  getEntry,
  recalculateEntry,
  reopenEntry,
  saveEntryLines,
} from '../services/statements.service';
import {
  ACTION_LABELS,
  collectChanges,
  formatAmount,
  monthLabel,
  STATEMENT_LABELS,
  toInputText,
  type LineDrafts,
} from '../utils/statements';

/** A chave leva a classe, a competência e a versão: `<classe>|<AAAA-MM>#<n>`. */
const loadEntry = (key: string) => {
  const [classId = '', rest = ''] = key.split('|');
  return getEntry(classId, rest.split('#')[0] ?? '');
};

const signed = (line: StatementLine) => (line.sinal < 0 ? '(−) ' : '');

export function BalanceNote({ balance }: { balance: Balance }) {
  if (!balance) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-lg border border-hairline bg-canvas-soft px-4 py-3 text-body-md"
    >
      <span className="tnum text-ink-secondary">
        Ativo {formatCurrency(balance.ativo)} = passivo {formatCurrency(balance.passivo)} + PL{' '}
        {formatCurrency(balance.patrimonio_liquido)}
      </span>
      {balance.fecha ? (
        <Pill tone="gold">Balanço fecha</Pill>
      ) : (
        <Pill tone="overdue">Não fecha: diferença de {formatCurrency(balance.diferenca)}</Pill>
      )}
    </div>
  );
}

function ReopenModal({
  onClose,
  onConfirm,
  busy,
  error,
}: {
  onClose: () => void;
  onConfirm: (reason: string) => void;
  busy: boolean;
  error: string | null;
}) {
  const [reason, setReason] = useState('');
  return (
    <Modal
      open
      title="Reabrir a apuração"
      subtitle="A apuração volta a rascunho e sai da consolidação até ser fechada de novo."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={busy || reason.trim().length < 5}
            onClick={() => onConfirm(reason.trim())}
          >
            {busy ? 'Reabrindo…' : 'Reabrir'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Por que reabre" hint="Mínimo de 5 caracteres. Fica na história da apuração.">
          <TextArea value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {error ? (
          <p role="alert" className="text-body-md text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export interface EntryViewProps {
  classId: string;
  period: string;
  canWrite: boolean;
  version: number;
  onBack: () => void;
  /** A apuração mudou (a lista de competências recarrega). */
  onChanged: () => void;
}

/**
 * Uma apuração: DRE, fluxo de caixa e balanço do mês. Em rascunho, o analista digita os valores
 * das linhas, recalcula as sugestões (da carteira publicada e da captação do mês) e fecha; fechada,
 * só se lê, até reabrir com motivo. Os subtotais e totais vêm do motor: a tela não soma.
 */
export function EntryView({
  classId,
  period,
  canWrite,
  version,
  onBack,
  onChanged,
}: EntryViewProps) {
  const [local, setLocal] = useState(0);
  const remote = useRemote(`${classId}|${period}#${version}.${local}`, loadEntry);
  const [kind, setKind] = useState<StatementKind>('dre');
  const [drafts, setDrafts] = useState<LineDrafts>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reopening, setReopening] = useState(false);

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return <LoadingSkeleton variant="table" rows={8} />;
  const entry: Entry | null = remote.data;
  if (!entry) {
    return (
      <EmptyState title="Competência sem apuração">
        <Button variant="secondary" onClick={onBack}>
          Voltar às competências
        </Button>
      </EmptyState>
    );
  }

  const draft = entry.status === 'rascunho';
  const editable = draft && canWrite;
  const statement = entry.demonstracoes.find((s) => s.demonstracao === kind);
  const kinds = entry.demonstracoes.map((s) => s.demonstracao);
  const pending = collectChanges(entry, drafts);
  const dirty = pending.ok && pending.lines.length > 0;

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setDrafts({});
      setReopening(false);
      setNotice(done);
      setLocal((n) => n + 1);
      onChanged();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'A operação não foi feita.');
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!pending.ok) {
      setError(pending.message);
      return;
    }
    void run(() => saveEntryLines(entry.id, pending.lines), 'Valores salvos.');
  };

  const setValue = (id: string, value: string) =>
    setDrafts((current) => ({ ...current, [id]: { ...current[id], value } }));
  const setNote = (id: string, note: string) =>
    setDrafts((current) => ({ ...current, [id]: { ...current[id], note } }));

  return (
    <section aria-label={`Apuração de ${monthLabel(period)}`} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" onClick={onBack}>
            ← Competências
          </Button>
          <h3 className="text-heading-md text-ink-heading">{monthLabel(period)}</h3>
          <Pill tone={draft ? 'neutral' : 'gold'}>{draft ? 'Rascunho' : 'Fechado'}</Pill>
          <Pill tone="tag">Modelo: {entry.modelo}</Pill>
          {entry.origem === 'sistema_anterior' ? (
            <Pill tone="tag">migrada do sistema anterior</Pill>
          ) : null}
        </div>
        {canWrite ? (
          <div className="flex flex-wrap items-center gap-2">
            {draft ? (
              <>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(() => recalculateEntry(entry.id), 'Sugestões recalculadas.')
                  }
                >
                  Recalcular sugestões
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy || dirty}
                  onClick={() => void run(() => closeEntry(entry.id), 'Mês fechado.')}
                >
                  Fechar mês
                </Button>
                <Button variant="primary" disabled={busy || !dirty} onClick={save}>
                  {busy ? 'Salvando…' : 'Salvar valores'}
                </Button>
              </>
            ) : (
              <Button variant="secondary" disabled={busy} onClick={() => setReopening(true)}>
                Reabrir
              </Button>
            )}
          </div>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-body-md text-destructive">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-body-md text-success">
          {notice}
        </p>
      ) : null}
      {draft && dirty ? (
        <p className="text-body-md text-ink-secondary">
          Há valores digitados ainda não salvos. Salve antes de fechar o mês.
        </p>
      ) : null}

      <FilterChips<StatementKind>
        label="Demonstração"
        value={kind}
        onChange={setKind}
        options={kinds.map((id) => ({ id, label: STATEMENT_LABELS[id] }))}
      />

      {statement ? (
        <>
          <DataTable<StatementLine>
            caption={`${statement.rotulo} de ${monthLabel(period)}`}
            rows={statement.linhas}
            getRowKey={(row) => `${row.secao}|${row.rotulo}|${row.tipo}`}
            maxHeight="none"
            columns={[
              { key: 'secao', header: 'Seção', width: '180px', render: (row) => row.secao },
              {
                key: 'rotulo',
                header: 'Linha',
                render: (row) => (
                  <span
                    className={cn(
                      row.tipo === 'subtotal' || row.tipo === 'total' ? 'font-medium' : '',
                      row.tipo === 'total' && 'text-ink-heading'
                    )}
                  >
                    {row.tipo === 'line' ? signed(row) : null}
                    {row.rotulo}
                  </span>
                ),
              },
              {
                key: 'sugerido',
                header: 'Sugerido',
                numeric: true,
                width: '150px',
                render: (row) =>
                  row.tipo === 'line' && row.valor_sugerido !== null
                    ? formatAmount(row.valor_sugerido)
                    : null,
              },
              {
                key: 'digitado',
                header: 'Valor',
                numeric: true,
                width: '170px',
                render: (row) => {
                  if (row.tipo !== 'line' || !row.id) return null;
                  if (!editable) return formatAmount(row.valor_digitado);
                  const id = row.id;
                  return (
                    <TextInput
                      aria-label={`Valor de ${row.rotulo}`}
                      className="tnum h-7 text-right"
                      inputMode="decimal"
                      value={drafts[id]?.value ?? toInputText(row.valor_digitado)}
                      disabled={busy}
                      onChange={(event) => setValue(id, event.target.value)}
                    />
                  );
                },
              },
              {
                key: 'resultado',
                header: 'Resultado',
                numeric: true,
                width: '160px',
                render: (row) =>
                  row.tipo === 'header' ? null : (
                    <span className={cn(row.tipo !== 'line' && 'font-medium')}>
                      {formatAmount(row.valor)}
                    </span>
                  ),
              },
              {
                key: 'selo',
                header: 'Dado',
                width: '110px',
                render: (row) =>
                  row.selo ? (
                    <StatusSeal status={row.selo === 'estimado' ? 'estimated' : 'manual'} />
                  ) : null,
              },
              {
                key: 'nota',
                header: 'Nota',
                width: '220px',
                render: (row) => {
                  if (row.tipo !== 'line' || !row.id) return null;
                  if (!editable) return row.nota;
                  const id = row.id;
                  return (
                    <TextInput
                      aria-label={`Nota de ${row.rotulo}`}
                      className="h-7"
                      value={drafts[id]?.note ?? row.nota ?? ''}
                      disabled={busy}
                      onChange={(event) => setNote(id, event.target.value)}
                    />
                  );
                },
              },
            ]}
          />
          <p className="tnum text-body-md text-ink-secondary">
            {statement.rotulo}: {formatAmount(statement.total)}
          </p>
        </>
      ) : null}

      {kind === 'bp' ? <BalanceNote balance={entry.balanco} /> : null}

      <details className="rounded-lg border border-hairline bg-canvas px-4 py-3">
        <summary className="cursor-pointer text-body-md text-ink-secondary">
          História da apuração ({entry.historico.length})
        </summary>
        <ul className="mt-3 flex flex-col gap-1 text-body-md">
          {entry.historico.map((item) => (
            <li key={`${item.em}|${item.acao}`} className="flex flex-wrap gap-2">
              <span className="tnum text-ink-mute">{formatDate(item.em)}</span>
              <span>{ACTION_LABELS[item.acao] ?? item.acao}</span>
              {item.por ? <span className="text-ink-secondary">por {item.por}</span> : null}
              {item.nota ? <span className="text-ink-secondary">— {item.nota}</span> : null}
            </li>
          ))}
        </ul>
      </details>

      {reopening ? (
        <ReopenModal
          busy={busy}
          error={error}
          onClose={() => setReopening(false)}
          onConfirm={(reason) =>
            void run(() => reopenEntry(entry.id, reason), 'Apuração reaberta.')
          }
        />
      ) : null}
    </section>
  );
}
