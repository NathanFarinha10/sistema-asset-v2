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
} from '../utils/capitalFlows';

const todayIso = () => new Date().toISOString().slice(0, 10);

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
            ? 'Registrar captação em oferta'
            : 'Registrar aporte'
          : 'Registrar resgate'
      }
      subtitle={
        closed
          ? 'Fundo fechado: só nova oferta capta. O lançamento entra na captação do dashboard.'
          : 'O dinheiro que entrou ou saiu do fundo. O lançamento entra na captação do dashboard.'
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
        <Field label="Data" hint="O dia em que o dinheiro entrou ou saiu. Não pode ser futuro.">
          <DateInput
            value={form.date}
            max={todayIso()}
            onChange={(event) => set('date', event.target.value)}
          />
        </Field>
        <Field label="Valor (R$)" hint="Aceita vírgula decimal.">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={form.amount}
            onChange={(event) => set('amount', event.target.value)}
          />
        </Field>
      </div>
      <Field label="Cotas (opcional)" hint="As cotas emitidas ou resgatadas, se souber.">
        <TextInput
          className="tnum"
          inputMode="decimal"
          value={form.quotas}
          onChange={(event) => set('quotas', event.target.value)}
        />
      </Field>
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
      title={`Anular ${flow.tipo_rotulo.toLowerCase()} de ${formatDate(flow.data)}`}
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
  const totals = flowTotals(fund.lancamentos);
  const open = fund.fundo.condominio === 'aberto';
  const close = () => setDialog(null);

  return (
    <PanelSection title="Captação registrada">
      <div className="flex flex-wrap items-center gap-2">
        {fund.fundo.condominio ? (
          <Pill>{CONDOMINIUM_LABELS[fund.fundo.condominio]}</Pill>
        ) : (
          <Pill tone="gold">Sem condomínio no Cadastro</Pill>
        )}
        <p className="text-body-md text-ink-secondary">{rulesText(fund.fundo.condominio)}</p>
      </div>

      {fund.fundo.condominio === null ? (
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
            {
              label: 'Aportes registrados',
              value: formatCurrency(totals.inflows),
              context: open ? 'Aplicações de cotistas' : 'Ofertas',
              status: 'manual',
            },
            ...(open
              ? [
                  {
                    label: 'Resgates registrados',
                    value: formatCurrency(totals.outflows),
                    context: 'Resgates de cotistas',
                    status: 'manual' as const,
                  },
                ]
              : []),
            {
              label: 'Captação líquida',
              value: totals.count === 0 ? '—' : formatCurrency(totals.net),
              context:
                totals.count === 0
                  ? 'Nenhum lançamento: sem registro, e não captação zero'
                  : `${formatNumber(totals.count)} lançamento(s) vigente(s)`,
              status: 'manual',
            },
          ]}
        />
      )}

      {canManage && fund.fundo.condominio !== null ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            disabled={activeClasses(fund).length === 0}
            onClick={() => setDialog({ kind: 'aporte' })}
          >
            {open ? 'Registrar aporte' : 'Registrar captação em oferta'}
          </Button>
          {open ? (
            <Button
              variant="secondary"
              disabled={activeClasses(fund).length === 0}
              onClick={() => setDialog({ kind: 'resgate' })}
            >
              Registrar resgate
            </Button>
          ) : null}
        </div>
      ) : null}

      <DataTable
        caption="Lançamentos de captação do fundo"
        rows={fund.lancamentos}
        getRowKey={(row) => row.id}
        density="comfortable"
        emptyMessage="Nenhum aporte ou resgate lançado neste fundo."
        columns={[
          { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
          {
            key: 'tipo',
            header: 'Tipo',
            render: (row) => (
              <span className={row.anulado_em ? 'text-ink-mute line-through' : undefined}>
                {row.tipo_rotulo}
              </span>
            ),
          },
          { key: 'classe', header: 'Classe', render: (row) => row.classe_nome },
          {
            key: 'canal',
            header: 'Origem',
            render: (row) => (row.canal === 'oferta' ? (row.oferta ?? 'Oferta') : 'Movimentação'),
          },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (row) => (
              <span className={row.anulado_em ? 'text-ink-mute line-through' : undefined}>
                {row.tipo === 'resgate' ? '−' : ''}
                {formatCurrency(row.valor)}
              </span>
            ),
          },
          {
            key: 'cotas',
            header: 'Cotas',
            numeric: true,
            render: (row) => (row.cotas === null ? null : formatNumber(row.cotas, 6)),
          },
          {
            key: 'nota',
            header: 'Nota',
            render: (row) =>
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
                        aria-label={`Anular o lançamento de ${formatDate(row.data)}`}
                        onClick={() => setDialog({ annul: row })}
                      >
                        Anular
                      </Button>
                    ),
                },
              ]
            : []),
        ]}
      />
      <p className="text-caption text-ink-mute">
        Lançado à mão, com autor e data. Nada se apaga: o erro se anula, com motivo. A captação do
        Dashboard soma estes lançamentos; ela não é deduzida do crescimento do PL.
      </p>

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
