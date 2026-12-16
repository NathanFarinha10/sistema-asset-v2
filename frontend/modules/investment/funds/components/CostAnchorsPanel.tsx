'use client';

import { useState, type ReactNode } from 'react';

import { ActionModal, requireReason } from '@/shared/components/ui/ActionModal';
import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { InfoHint } from '@/shared/components/ui/InfoHint';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { createRefreshSignal } from '@/shared/lib/refreshSignal';
import { todayIso } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { typedDecimal } from '@/shared/utils/decimalInput';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { CostAnchorAsset, CostAnchorRecord } from '../schemas/funds.schemas';
import { annulCostAnchor, createCostAnchor, getCostAnchors } from '../services/funds.service';
import {
  buildAnchorBody,
  costGap,
  costOrigin,
  instrumentsWithAnchor,
} from '../utils/costAnchorView';

import { ToolHeader } from './FundPortfolioTools';

const costAnchorSignal = createRefreshSignal();

const load = (key: string) => {
  const [fundId, positionId] = key.split('|');
  return getCostAnchors(fundId, positionId);
};

/** O modal de informar o preço médio de um ativo (`informar_preco_medio`). */
function InformButton({
  fundId,
  classId,
  asset,
  carteiraDate,
  update,
}: {
  fundId: string;
  classId: string | null;
  asset: CostAnchorAsset;
  carteiraDate: string;
  /** Já há um preço médio vigente: o lançamento novo passa a valer no lugar dele. */
  update: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(carteiraDate);
  const [quantity, setQuantity] = useState(typedDecimal(asset.quantidade));
  const [price, setPrice] = useState(
    asset.custo_medio === null ? '' : typedDecimal(asset.custo_medio)
  );
  const [reason, setReason] = useState('');

  const reset = () => {
    setDate(carteiraDate);
    setQuantity(typedDecimal(asset.quantidade));
    setPrice(asset.custo_medio === null ? '' : typedDecimal(asset.custo_medio));
    setReason('');
  };

  const submit = async () => {
    const body = buildAnchorBody({
      classId,
      instrumentId: asset.instrumento_id,
      description: asset.descricao,
      date,
      quantity,
      price,
      reason,
      today: todayIso(),
    });
    await createCostAnchor(fundId, body);
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`${update ? 'Atualizar' : 'Informar'} o preço médio de ${asset.descricao}`}
        onClick={() => {
          reset();
          setOpen(true);
        }}
      >
        {update ? 'Atualizar' : 'Informar'}
      </Button>
      {open ? (
        <ActionModal
          title="Informar preço médio"
          subtitle={asset.descricao}
          submitLabel="Salvar preço médio"
          onSubmit={submit}
          onDone={() => costAnchorSignal.notify()}
          onClose={() => setOpen(false)}
        >
          <p className="text-body-md text-ink-secondary">
            Vale como a posição ao fim da data-base. Compras e vendas decididas depois dela mexem no
            custo; o que veio antes já está dentro deste número.
          </p>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Data-base">
              <DateInput
                max={todayIso()}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </Field>
            <Field label="Quantidade">
              <TextInput
                inputMode="decimal"
                className="tnum"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
              />
            </Field>
            <Field label="Preço médio">
              <TextInput
                inputMode="decimal"
                className="tnum"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Origem do número (motivo)">
            <TextArea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </ActionModal>
      ) : null}
    </>
  );
}

/** Anula um preço médio informado, com motivo; ele fica no histórico. */
function AnnulButton({ fundId, record }: { fundId: string; record: CostAnchorRecord }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Anular o preço médio de ${record.descricao} em ${formatDate(record.data_base)}`}
        onClick={() => {
          setReason('');
          setOpen(true);
        }}
      >
        Anular
      </Button>
      {open ? (
        <ActionModal
          title="Anular preço médio"
          subtitle={`${record.descricao} · ${formatDate(record.data_base)}`}
          submitLabel="Anular"
          onSubmit={async () => {
            await annulCostAnchor(fundId, record.id, requireReason(reason));
          }}
          onDone={() => costAnchorSignal.notify()}
          onClose={() => setOpen(false)}
        >
          <p className="text-body-md text-ink-secondary">
            O lançamento fica no histórico. O custo volta a seguir o lançamento anterior ou o
            histórico da carteira.
          </p>
          <Field label="Motivo da anulação">
            <TextArea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </ActionModal>
      ) : null}
    </>
  );
}

/**
 * Carteira › Preço Médio: o custo médio de cada ativo da carteira escolhida e de onde ele saiu, e os
 * preços médios que o analista informou. O informado é o ponto de partida do custo, independente do
 * registro das operações antigas; as compras e vendas decididas depois dele seguem a mecânica de
 * sempre. Quem pode informar (`informar_preco_medio`) lança e anula; o custo é do motor
 * `positionCost`, e a tela só o lê.
 */
export function CostAnchorsPanel({
  fundId,
  positionId,
  dateControl,
  canEdit = false,
}: {
  fundId: string;
  positionId: string;
  dateControl: ReactNode;
  canEdit?: boolean;
}) {
  const version = costAnchorSignal.useVersion();
  const remote = useRemote(`${fundId}|${positionId}|${version}`, load);
  const header = <ToolHeader title="Preço Médio" dateControl={dateControl} />;

  if (remote?.status === 'loading') {
    return (
      <section className="flex flex-col gap-4">
        {header}
        <LoadingSkeleton variant="table" rows={6} />
      </section>
    );
  }
  if (remote?.status === 'error') {
    return (
      <section className="flex flex-col gap-4">
        {header}
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      </section>
    );
  }
  if (remote?.status !== 'ready') return null;
  const view = remote.data;

  if (view.ativos.length === 0) {
    return (
      <section className="flex flex-col gap-4">
        {header}
        <EmptyState title="Nenhum ativo com preço médio a informar">
          A carteira não traz ativo identificado no cadastro com quantidade.
        </EmptyState>
      </section>
    );
  }

  const withAnchor = instrumentsWithAnchor(view.lancamentos);

  return (
    <section className="flex flex-col gap-4">
      {header}
      <DataTable
        caption="Preço médio dos ativos da carteira"
        rows={view.ativos}
        getRowKey={(row) => row.instrumento_id}
        density="dense"
        maxHeight="none"
        stickyFirstColumn
        columns={[
          {
            key: 'ativo',
            header: 'Ativo',
            render: (row) => <span>{row.descricao}</span>,
          },
          {
            key: 'quantidade',
            header: 'Quantidade',
            numeric: true,
            render: (row) => formatNumber(row.quantidade, 6),
          },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (row) => formatCurrency(row.valor),
          },
          {
            key: 'custo_medio',
            header: 'Preço médio',
            numeric: true,
            render: (row) => {
              const gap = costGap(row);
              if (row.custo_medio === null) {
                return (
                  <span className="flex items-center justify-end gap-1.5 text-ink-mute">
                    —{gap ? <InfoHint text={gap} /> : null}
                  </span>
                );
              }
              return formatNumber(row.custo_medio, 6);
            },
          },
          { key: 'origem', header: 'Origem do custo', render: (row) => costOrigin(row) },
          {
            key: 'desde',
            header: 'Desde',
            numeric: true,
            render: (row) => formatDate(row.custo_desde),
          },
          ...(canEdit
            ? [
                {
                  key: 'acao',
                  header: 'Preço médio informado',
                  render: (row: CostAnchorAsset) => (
                    <InformButton
                      fundId={fundId}
                      classId={view.carteira.classe_id}
                      asset={row}
                      carteiraDate={view.carteira.data}
                      update={withAnchor.has(row.instrumento_id)}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />

      <div className="flex flex-col gap-3">
        <h4 className="text-heading-md text-ink-heading">Preços médios informados</h4>
        {view.lancamentos.length === 0 ? (
          <p className="text-body-md text-ink-mute">
            Nenhum preço médio informado nesta subclasse. O custo parte do histórico da carteira.
          </p>
        ) : (
          <DataTable
            caption="Preços médios informados pelo analista"
            rows={view.lancamentos}
            getRowKey={(row) => row.id}
            density="dense"
            maxHeight={360}
            columns={[
              { key: 'ativo', header: 'Ativo', render: (row) => row.descricao },
              {
                key: 'data_base',
                header: 'Data-base',
                numeric: true,
                render: (row) => formatDate(row.data_base),
              },
              {
                key: 'quantidade',
                header: 'Quantidade',
                numeric: true,
                render: (row) => formatNumber(row.quantidade, 6),
              },
              {
                key: 'preco_medio',
                header: 'Preço médio',
                numeric: true,
                render: (row) => formatNumber(row.preco_medio, 6),
              },
              { key: 'motivo', header: 'Origem do número', render: (row) => row.motivo },
              {
                key: 'registrado',
                header: 'Informado por',
                render: (row) => (
                  <span>
                    {row.registrado_por ?? 'Sem autor'} ·{' '}
                    <span className="tnum">{formatDate(row.registrado_em.slice(0, 10))}</span>
                  </span>
                ),
              },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) =>
                  row.situacao === 'vigente' ? (
                    <Pill tone="neutral">Vigente</Pill>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <Pill tone="tag">Anulado</Pill>
                      {row.motivo_anulacao ? (
                        <InfoHint tone="mute" text={row.motivo_anulacao} />
                      ) : null}
                    </span>
                  ),
              },
              ...(canEdit
                ? [
                    {
                      key: 'acao',
                      header: '',
                      render: (row: CostAnchorRecord) =>
                        row.situacao === 'vigente' ? (
                          <AnnulButton fundId={fundId} record={row} />
                        ) : null,
                    },
                  ]
                : []),
            ]}
          />
        )}
      </div>
    </section>
  );
}
