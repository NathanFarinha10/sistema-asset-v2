'use client';

import Link from 'next/link';
import { useState } from 'react';

import { ActionModal, requireReason } from '@/shared/components/ui/ActionModal';
import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { PanelSection } from '@/shared/components/ui/FactList';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { useFundFlows } from '../hooks/useFundFlows';
import type { CapitalFlow, FundFlows } from '../schemas/capitalFlows.schemas';
import { annulFlow, registerFlow } from '../services/capitalFlows.service';
import {
  activeClasses,
  buildFlowBody,
  CONDOMINIUM_LABELS,
  emptyFlowForm,
  flowTotals,
  rulesText,
  splitFlows,
} from '../utils/capitalFlows';

/** Hoje na data local (AAAA-MM-DD): o `toISOString` viraria o dia no fim da tarde, em UTC. */
const todayIso = () => new Date().toLocaleDateString('en-CA');

function FlowModal({
  fundId,
  kind,
  fund,
  preferredClassId,
  onClose,
  onDone,
}: {
  fundId: string;
  kind: 'aporte' | 'resgate';
  fund: FundFlows;
  preferredClassId: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const classes = activeClasses(fund);
  const initialClass = classes.find((c) => c.id === preferredClassId)?.id ?? classes[0]?.id ?? '';
  const [form, setForm] = useState(() => emptyFlowForm(initialClass, todayIso()));
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const closed = fund.aceita.oferta_obrigatoria;

  const submit = async () => {
    const built = buildFlowBody(kind, form, fund.aceita, todayIso());
    if (!built.ok) throw new Error(built.message);
    await registerFlow(fundId, built.body);
  };

  return (
    <ActionModal
      title={
        kind === 'aporte'
          ? closed
            ? 'Registrar Captação em Oferta'
            : 'Registrar Aporte'
          : 'Registrar Resgate'
      }
      submitLabel="Registrar"
      onSubmit={submit}
      onDone={onDone}
      onClose={onClose}
    >
      <Field label="Classe">
        <Select value={form.classId} onChange={(event) => set('classId', event.target.value)}>
          {classes.length === 0 ? <option value="">Sem classe ativa</option> : null}
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Select>
      </Field>
      {closed ? (
        <Field
          label="Oferta"
          hint='Identifique a oferta, por exemplo "5ª emissão" ou "Oferta restrita 2026".'
        >
          <TextInput
            value={form.offering}
            onChange={(event) => set('offering', event.target.value)}
          />
        </Field>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label={kind === 'resgate' ? 'Data de solicitação' : 'Data de solicitação (opcional)'}
        >
          <DateInput
            value={form.requestDate}
            max={todayIso()}
            onChange={(event) => set('requestDate', event.target.value)}
          />
        </Field>
        <Field label="Data de liquidação">
          <DateInput
            value={form.settlementDate}
            min={form.requestDate || undefined}
            onChange={(event) => set('settlementDate', event.target.value)}
          />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Valor (R$)">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={form.amount}
            onChange={(event) => set('amount', event.target.value)}
          />
        </Field>
        <Field label="Cotas (opcional)">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={form.quotas}
            onChange={(event) => set('quotas', event.target.value)}
          />
        </Field>
      </div>
      <Field label="Nota (opcional)">
        <TextArea value={form.note} onChange={(event) => set('note', event.target.value)} />
      </Field>
    </ActionModal>
  );
}

function AnnulModal({
  flow,
  onClose,
  onDone,
}: {
  flow: CapitalFlow;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <ActionModal
      title={`Anular ${flow.tipo_rotulo.toLowerCase()} de ${formatDate(flow.data_liquidacao)}`}
      subtitle="O lançamento continua no histórico, marcado como anulado, e sai da captação."
      submitLabel="Anular"
      onSubmit={async () => annulFlow(flow.id, requireReason(reason))}
      onDone={onDone}
      onClose={onClose}
    >
      <Field label="Motivo" hint="Por que o lançamento está errado. Pelo menos 5 caracteres.">
        <TextArea value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
    </ActionModal>
  );
}

const struck = (flow: CapitalFlow) => (flow.anulado_em ? 'text-ink-mute line-through' : undefined);

/** As colunas das duas tabelas (a liquidar e realizados): a mesma leitura, em blocos separados. */
function flowColumns(canManage: boolean, onAnnul: (flow: CapitalFlow) => void) {
  return [
    {
      key: 'solicitacao',
      header: 'Solicitação',
      numeric: true,
      render: (row: CapitalFlow) =>
        row.data_solicitacao ? formatDate(row.data_solicitacao) : null,
    },
    {
      key: 'liquidacao',
      header: 'Liquidação',
      numeric: true,
      render: (row: CapitalFlow) => formatDate(row.data_liquidacao),
    },
    {
      key: 'tipo',
      header: 'Tipo',
      render: (row: CapitalFlow) => <span className={struck(row)}>{row.tipo_rotulo}</span>,
    },
    { key: 'classe', header: 'Classe', render: (row: CapitalFlow) => row.classe_nome },
    {
      key: 'canal',
      header: 'Origem',
      render: (row: CapitalFlow) =>
        row.canal === 'oferta' ? (row.oferta ?? 'Oferta') : 'Movimentação',
    },
    {
      key: 'valor',
      header: 'Valor',
      numeric: true,
      render: (row: CapitalFlow) => (
        <span className={struck(row)}>
          {row.tipo === 'resgate' ? '−' : ''}
          {formatCurrency(row.valor)}
        </span>
      ),
    },
    {
      key: 'cotas',
      header: 'Cotas',
      numeric: true,
      render: (row: CapitalFlow) => (row.cotas === null ? null : formatNumber(row.cotas, 6)),
    },
    {
      key: 'nota',
      header: 'Nota',
      render: (row: CapitalFlow) =>
        row.anulado_em ? (
          <span className="flex flex-col">
            <Pill>Anulado</Pill>
            <span className="text-caption text-ink-mute">{row.motivo_da_anulacao}</span>
          </span>
        ) : (
          row.nota
        ),
    },
    ...(canManage
      ? [
          {
            key: 'acao',
            header: 'Ação',
            render: (row: CapitalFlow) =>
              row.anulado_em ? null : (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Anular o lançamento de ${formatDate(row.data_liquidacao)}`}
                  onClick={() => onAnnul(row)}
                >
                  Anular
                </Button>
              ),
          },
        ]
      : []),
  ];
}
type Dialog = { kind: 'aporte' | 'resgate' } | { annul: CapitalFlow } | null;

/**
 * A captação registrada do fundo (Carteira › Movimentações): o dinheiro que entrou e saiu de fato,
 * lançado à mão até haver o arquivo do escriturador. O condomínio do Cadastro decide o que se
 * lança: o fundo fechado capta só em nova oferta; o aberto, em aplicação e resgate. A captação do
 * dashboard soma estes lançamentos e nada mais, nunca o crescimento do PL.
 */
export function CapitalFlowsPanel({
  fundId,
  classId,
  canManage,
}: {
  fundId: string;
  /** A classe da página: já vem escolhida no lançamento. */
  classId: string | null;
  canManage: boolean;
}) {
  const { state, reload } = useFundFlows(fundId);
  const [dialog, setDialog] = useState<Dialog>(null);

  if (state.status === 'loading') return <LoadingSkeleton variant="table" rows={3} />;
  if (state.status === 'error') return <ErrorState code={state.code}>{state.message}</ErrorState>;
  const fund = state.data;
  const { settled, upcoming } = splitFlows(fund.lancamentos);
  const totals = flowTotals(settled);
  const pending = flowTotals(upcoming);
  const open = fund.fundo.condominio === 'aberto';
  const classified = fund.fundo.condominio !== null;
  const close = () => setDialog(null);
  const columns = flowColumns(canManage, (flow) => setDialog({ annul: flow }));

  return (
    <PanelSection title="Captação registrada">
      {fund.fundo.condominio !== 'fechado' ? (
        <div className="flex flex-wrap items-center gap-2">
          {fund.fundo.condominio ? (
            <Pill>{CONDOMINIUM_LABELS[fund.fundo.condominio]}</Pill>
          ) : (
            <Pill tone="gold">Sem condomínio no Cadastro</Pill>
          )}
          <p className="text-body-md text-ink-secondary">{rulesText(fund.fundo.condominio)}</p>
        </div>
      ) : null}

      {!classified ? (
        <p className="text-body-md">
          <Link
            href={`/cadastro/fundos?fundo=${fund.fundo.id}`}
            className="text-primary underline-offset-2 hover:underline"
          >
            Classificar o fundo no Cadastro
          </Link>
        </p>
      ) : (
        <FiguresBand
          figures={[
            { label: 'Aportes registrados', value: formatCurrency(totals.inflows) },
            ...(open
              ? [{ label: 'Resgates registrados', value: formatCurrency(totals.outflows) }]
              : []),
            {
              label: 'Captação líquida',
              value: totals.count === 0 ? '—' : formatCurrency(totals.net),
              context:
                totals.count === 0
                  ? undefined
                  : `${formatNumber(totals.count)} lançamento(s) vigente(s)`,
            },
            ...(upcoming.length > 0
              ? [
                  {
                    label: 'Aportes a liquidar',
                    value: formatCurrency(pending.inflows),
                  },
                  ...(open
                    ? [{ label: 'Resgates a liquidar', value: formatCurrency(pending.outflows) }]
                    : []),
                ]
              : []),
          ]}
        />
      )}

      {canManage && classified ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            disabled={activeClasses(fund).length === 0}
            onClick={() => setDialog({ kind: 'aporte' })}
          >
            {open ? 'Registrar Aporte' : 'Registrar Captação em Oferta'}
          </Button>
          {open ? (
            <Button
              variant="secondary"
              disabled={activeClasses(fund).length === 0}
              onClick={() => setDialog({ kind: 'resgate' })}
            >
              Registrar Resgate
            </Button>
          ) : null}
        </div>
      ) : null}

      {classified ? (
        <section aria-label="A liquidar" className="flex flex-col gap-3">
          <h3 className="text-heading-md text-ink-heading">A liquidar</h3>
          <DataTable
            caption="Aportes e resgates a liquidar"
            rows={upcoming}
            getRowKey={(row) => row.id}
            density="comfortable"
            emptyMessage="Nenhum aporte ou resgate a liquidar."
            columns={columns}
          />
        </section>
      ) : null}

      <section aria-label="Realizados" className="flex flex-col gap-3">
        <h3 className="text-heading-md text-ink-heading">Realizados</h3>
        <DataTable
          caption="Lançamentos de captação já liquidados"
          rows={settled}
          getRowKey={(row) => row.id}
          density="comfortable"
          emptyMessage="Nenhum aporte ou resgate lançado neste fundo."
          columns={columns}
        />
      </section>
      {dialog && 'kind' in dialog ? (
        <FlowModal
          fundId={fundId}
          kind={dialog.kind}
          fund={fund}
          preferredClassId={classId}
          onClose={close}
          onDone={reload}
        />
      ) : null}
      {dialog && 'annul' in dialog ? (
        <AnnulModal flow={dialog.annul} onClose={close} onDone={reload} />
      ) : null}
    </PanelSection>
  );
}
