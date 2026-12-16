'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatDate, formatNumber } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { ManualPrice, PriceAssetDetail, PriceObservation } from '../schemas/prices.schemas';
import { getPriceAsset } from '../services/prices.service';
import {
  APPROVALS_ROUTE,
  canAnnulManual,
  categoryLabel,
  detailKey,
  formatInstant,
  formatPoints,
  formatPrice,
  hasMark,
  manualOriginLabel,
  manualState,
  observationScope,
  parseDetailKey,
  sourceLabel,
} from '../utils/prices';

import { AnnulManualModal } from './AnnulManualModal';
import { MarkList } from './MarkBadge';

/** A chave (`ativo:<id>#<versão>#<data>`) leva tudo o que define o recurso. */
const loadDetail = (key: string) => {
  const { id, asOf } = parseDetailKey(key);
  return getPriceAsset(id, asOf);
};

export interface AssetPriceDetailProps {
  instrumentId: string;
  /** A data da faixa (`?data=`), enviada na leitura. */
  asOf: string | null;
  version: number;
  /** Informar e anular preço manual (`informar_preco`). */
  canWrite: boolean;
  /** Endereço da lista ("← Todos os ativos"). */
  backHref: string;
  /** Abre o modal de informar preço já com este ativo. */
  onInform: (instrumentId: string) => void;
  /** Um pedido foi enviado: a visão recarrega. */
  onChanged: () => void;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="micro-cap text-ink-mute">{label}</dt>
      <dd className="tnum text-body-md text-ink">{children}</dd>
    </div>
  );
}

/** O ativo aberto: preço escolhido e anterior, observações da janela e preços manuais. */
export function AssetPriceDetail({
  instrumentId,
  asOf,
  version,
  canWrite,
  backHref,
  onInform,
  onChanged,
}: AssetPriceDetailProps) {
  const remote = useRemote(detailKey(instrumentId, version, asOf), loadDetail);
  const detail = useLastReady(remote);
  const [annulling, setAnnulling] = useState<ManualPrice | null>(null);

  const back = (
    <Link href={backHref} className="text-body-md text-primary underline-offset-2 hover:underline">
      ← Todos os ativos
    </Link>
  );

  if (!detail && remote?.status === 'error') {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      </div>
    );
  }
  if (!detail) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <LoadingSkeleton variant="page" rows={6} />
      </div>
    );
  }

  return (
    <DetailBody
      detail={detail}
      back={back}
      canWrite={canWrite}
      annulling={annulling}
      setAnnulling={setAnnulling}
      onInform={onInform}
      onChanged={onChanged}
    />
  );
}

interface DetailBodyProps {
  detail: PriceAssetDetail;
  back: ReactNode;
  canWrite: boolean;
  annulling: ManualPrice | null;
  setAnnulling: (price: ManualPrice | null) => void;
  onInform: (instrumentId: string) => void;
  onChanged: () => void;
}

function ManualSituation({ price }: { price: ManualPrice }) {
  const state = manualState(price);
  if (state === 'valid') return <Pill tone="neutral">Vigente</Pill>;
  if (state === 'annul_pending') {
    return (
      <span className="flex flex-col items-start gap-1">
        <Pill tone="gold">Anulação pedida</Pill>
        <Link href={APPROVALS_ROUTE} className="text-primary underline-offset-2 hover:underline">
          Abrir Aprovações
        </Link>
      </span>
    );
  }
  const by = price.anulado_por ? ` por ${price.anulado_por}` : '';
  const why = price.motivo_da_anulacao ? `. Motivo: ${price.motivo_da_anulacao}` : '';
  const text = `Anulado em ${formatInstant(price.anulado_em)}${by}${why}`;
  return <span className="text-ink-mute">{text}</span>;
}

/** A chave da linha da observação: a janela pode ter a mesma data e fonte em carteiras distintas. */
const observationKey = (row: PriceObservation) =>
  [row.data, row.fonte, row.fundo ?? '', row.classe ?? ''].join('|');

function DetailBody({
  detail,
  back,
  canWrite,
  annulling,
  setAnnulling,
  onInform,
  onChanged,
}: DetailBodyProps) {
  const previousNote =
    detail.preco_anterior === null
      ? ''
      : ` · ${sourceLabel(detail.fonte_anterior)} em ${formatDate(detail.data_anterior)}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        {back}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-heading-lg text-ink-heading">{detail.nome}</h2>
            {detail.fundo_da_casa ? <Pill tone="neutral">fundo da casa</Pill> : null}
            <MarkList marks={detail.marcas} />
          </div>
          {canWrite ? (
            <Button variant="secondary" onClick={() => onInform(detail.instrumento_id)}>
              Informar preço deste ativo
            </Button>
          ) : null}
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-4 rounded-lg border border-hairline bg-canvas p-5 shadow-level-1 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Categoria">{categoryLabel(detail.categoria)}</Fact>
        <Fact label="Data de referência">{formatDate(detail.data_referencia)}</Fact>
        <Fact label="Preço escolhido">{formatPrice(detail.preco)}</Fact>
        <Fact label="Fonte">{sourceLabel(detail.fonte)}</Fact>
        <Fact label="Data do preço">{formatDate(detail.data)}</Fact>
        <Fact label="Idade (dias)">{formatNumber(detail.idade_dias)}</Fact>
        <Fact label="Preço anterior">
          {formatPrice(detail.preco_anterior)}
          {previousNote}
        </Fact>
        <Fact label="Variação">
          <span className={cn(hasMark(detail, 'fora_do_padrao') && 'font-medium text-overdue')}>
            {formatPoints(detail.variacao_pct)}
          </span>
        </Fact>
      </dl>

      <section aria-label="Observações da janela" className="flex flex-col gap-3">
        <h3 className="text-heading-md text-ink-heading">Observações da janela</h3>
        {detail.observacoes.length === 0 ? (
          <EmptyState title="Nenhuma observação de preço">
            Nenhuma fonte trouxe preço deste ativo na janela de leitura.
          </EmptyState>
        ) : (
          <DataTable<PriceObservation>
            caption="Observações de preço da janela"
            rows={detail.observacoes}
            getRowKey={observationKey}
            maxHeight={360}
            columns={[
              {
                key: 'data',
                header: 'Data',
                numeric: true,
                render: (row) => formatDate(row.data),
              },
              { key: 'fonte', header: 'Fonte', render: (row) => sourceLabel(row.fonte) },
              {
                key: 'preco',
                header: 'Preço',
                numeric: true,
                render: (row) => formatPrice(row.preco),
              },
              {
                key: 'carteira',
                header: 'Fundo › subclasse',
                render: (row) => observationScope(row.fundo, row.classe),
              },
            ]}
          />
        )}
      </section>

      <section aria-label="Preços manuais" className="flex flex-col gap-3">
        <h3 className="text-heading-md text-ink-heading">Preços manuais</h3>
        {detail.precos_manuais.length === 0 ? (
          <EmptyState title="Nenhum preço manual">
            Este ativo nunca teve preço informado à mão.
          </EmptyState>
        ) : (
          <DataTable<ManualPrice>
            caption="Preços manuais do ativo"
            rows={detail.precos_manuais}
            getRowKey={(row) => row.id}
            maxHeight={360}
            columns={[
              {
                key: 'data',
                header: 'Data',
                numeric: true,
                render: (row) => formatDate(row.data),
              },
              {
                key: 'preco',
                header: 'Preço',
                numeric: true,
                render: (row) => formatPrice(row.preco),
              },
              { key: 'motivo', header: 'Motivo', render: (row) => row.motivo },
              {
                key: 'origem',
                header: 'Pedido e aprovação',
                render: (row) => manualOriginLabel(row),
              },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) => <ManualSituation price={row} />,
              },
              {
                key: 'acao',
                header: 'Ação',
                render: (row) =>
                  canAnnulManual(row, canWrite) ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Anular o preço manual de ${formatDate(row.data)}`}
                      onClick={() => setAnnulling(row)}
                    >
                      Anular
                    </Button>
                  ) : null,
              },
            ]}
          />
        )}
      </section>

      {annulling ? (
        <AnnulManualModal
          key={annulling.id}
          assetName={detail.nome}
          price={annulling}
          onClose={() => setAnnulling(null)}
          onDone={onChanged}
        />
      ) : null}
    </div>
  );
}
