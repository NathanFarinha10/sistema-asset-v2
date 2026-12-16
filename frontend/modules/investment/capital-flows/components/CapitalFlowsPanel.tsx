'use client';

import Link from 'next/link';
import { useState } from 'react';

import { ActionModal } from '@/shared/components/ui/ActionModal';
import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { PanelSection } from '@/shared/components/ui/FactList';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { useFundFlows } from '../hooks/useFundFlows';
import type { CapitalFlow, FundFlows } from '../schemas/capitalFlows.schemas';
import { registerFlow } from '../services/capitalFlows.service';
import {
  activeClasses,
  annulMotive,
  buildFlowBody,
  DEFAULT_HISTORY_FILTER,
  emptyFlowForm,
  filterHistory,
  flowStatus,
  flowTotals,
  FLOW_STATUS_LABELS,
  PERIOD_LABELS,
  rulesText,
  splitFlows,
  todayIso,
  type HistoryFilter,
  type KindFilter,
  type PeriodFilter,
} from '../utils/capitalFlows';

import { FlowFormFields } from './FlowFormFields';
import { FlowSheet } from './FlowSheet';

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
      <FlowFormFields
        form={form}
        set={set}
        kind={kind}
        classes={classes}
        offeringRequired={closed}
      />
    </ActionModal>
  );
}

const struck = (flow: CapitalFlow) => (flow.anulado_em ? 'text-ink-mute line-through' : undefined);

/** As colunas das duas tabelas (a liquidar e realizados): a mesma leitura, em blocos separados. */
function flowColumns() {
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
    { key: 'classe', header: 'Subclasse', render: (row: CapitalFlow) => row.classe_nome },
    {
      key: 'identificacao',
      header: 'Identificação',
      render: (row: CapitalFlow) => <span className={struck(row)}>{row.identificacao}</span>,
    },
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
            <Pill>{FLOW_STATUS_LABELS[flowStatus(row)]}</Pill>
            <span className="text-caption text-ink-mute">{annulMotive(row)}</span>
          </span>
        ) : (
          row.nota
        ),
    },
  ];
}
type Dialog = { kind: 'aporte' | 'resgate' } | { sheet: string } | null;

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
  /** A subclasse da página: já vem escolhida no lançamento. */
  classId: string | null;
  canManage: boolean;
}) {
  const { state, reload } = useFundFlows(fundId);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [history, setHistory] = useState<HistoryFilter>(DEFAULT_HISTORY_FILTER);

  if (state.status === 'loading') return <LoadingSkeleton variant="table" rows={3} />;
  if (state.status === 'error') return <ErrorState code={state.code}>{state.message}</ErrorState>;
  const fund = state.data;
  const { settled, upcoming } = splitFlows(fund.lancamentos);
  const shown = filterHistory(settled, history, todayIso());
  const totals = flowTotals(settled);
  const pending = flowTotals(upcoming);
  const open = fund.fundo.condominio === 'aberto';
  const classified = fund.fundo.condominio !== null;
  const close = () => setDialog(null);
  const columns = flowColumns();
  const sheetId = dialog && 'sheet' in dialog ? dialog.sheet : null;
  const sheetFlow = sheetId ? (fund.lancamentos.find((f) => f.id === sheetId) ?? null) : null;
  const relatedId = sheetFlow ? (sheetFlow.corrige_id ?? sheetFlow.corrigido_por_id) : null;
  const relatedFlow = relatedId ? (fund.lancamentos.find((f) => f.id === relatedId) ?? null) : null;
  const openSheet = (flow: CapitalFlow) => setDialog({ sheet: flow.id });

  return (
    <PanelSection title="Captação registrada">
      {!classified ? (
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="gold">Sem condomínio no Cadastro</Pill>
          <p className="text-body-md text-ink-secondary">{rulesText(null)}</p>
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
            onRowClick={openSheet}
            selectedKey={sheetId ?? undefined}
            density="comfortable"
            emptyMessage="Nenhum aporte ou resgate a liquidar."
            columns={columns}
          />
        </section>
      ) : null}

      <section aria-label="Realizados" className="flex flex-col gap-3">
        <h3 className="text-heading-md text-ink-heading">Realizados</h3>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <FilterChips<PeriodFilter>
            label="Período dos realizados"
            value={history.period}
            onChange={(period) => setHistory((current) => ({ ...current, period }))}
            options={(Object.keys(PERIOD_LABELS) as PeriodFilter[]).map((id) => ({
              id,
              label: PERIOD_LABELS[id],
            }))}
          />
          {open ? (
            <FilterChips<KindFilter>
              label="Tipo dos realizados"
              value={history.kind}
              onChange={(kind) => setHistory((current) => ({ ...current, kind }))}
              options={[
                { id: 'todos', label: 'Todos' },
                { id: 'aporte', label: 'Aportes' },
                { id: 'resgate', label: 'Resgates' },
              ]}
            />
          ) : null}
          <FilterChips<'vigentes' | 'todos'>
            label="Situação dos realizados"
            value={history.withRemoved ? 'todos' : 'vigentes'}
            onChange={(id) =>
              setHistory((current) => ({ ...current, withRemoved: id === 'todos' }))
            }
            options={[
              { id: 'vigentes', label: 'Somente Ativas' },
              { id: 'todos', label: 'Todas' },
            ]}
          />
        </div>
        <DataTable
          caption="Lançamentos de captação já liquidados"
          rows={shown}
          getRowKey={(row) => row.id}
          onRowClick={openSheet}
          selectedKey={sheetId ?? undefined}
          density="comfortable"
          emptyMessage={
            settled.length === 0
              ? 'Nenhum aporte ou resgate lançado neste fundo.'
              : 'Nenhum lançamento neste recorte. Amplie o período para ver os mais antigos.'
          }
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
      {sheetFlow ? (
        <FlowSheet
          key={sheetFlow.id}
          flow={sheetFlow}
          fund={fund}
          canManage={canManage}
          related={
            relatedFlow
              ? {
                  flow: relatedFlow,
                  relation: sheetFlow.corrige_id ? 'corrige' : 'corrigido_por',
                }
              : null
          }
          onOpen={openSheet}
          onClose={close}
          onChanged={reload}
        />
      ) : null}
    </PanelSection>
  );
}
