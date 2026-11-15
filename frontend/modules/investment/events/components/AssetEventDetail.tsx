'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type {
  AssetEntry,
  AssetEventDetail as AssetEventDetailData,
} from '../schemas/assetEvents.schemas';
import { getAssetEvent } from '../services/assetEvents.service';
import {
  accountLabel,
  assetEventKey,
  assetOriginLabel,
  assetSituation,
  canAnnulAsset,
  entryTypeLabel,
  groupByBook,
  parseAssetEventKey,
} from '../utils/assetEvents';
import { APPROVALS_ROUTE, formatInstant, formatPrecise } from '../utils/events';

import { AssetAnnulModal } from './AssetAnnulModal';
import { AssetSituationPill } from './AssetSituationPill';

/** A chave (`asset:<id>#n`) leva a versão: escrever muda a versão e recarrega. */
const loadDetail = (key: string) => getAssetEvent(parseAssetEventKey(key));

export interface AssetEventDetailProps {
  eventId: string;
  version: number;
  canWrite: boolean;
  /** O pedido de anulação aberto, se houver: o detalhe da API não o traz, a lista sim. */
  annulRequestId: string | null;
  /** Endereço da lista ("← Todos os eventos de ativos"). */
  backHref: string;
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

function legsText(entry: AssetEntry): ReactNode {
  return (
    <span className="flex flex-col gap-0.5 py-1">
      {entry.pernas.map((leg) => (
        <span key={`${leg.conta}|${leg.quantidade}|${leg.valor}`} className="tnum">
          {accountLabel(leg.conta)}
          {leg.quantidade === null ? '' : ` · ${formatPrecise(leg.quantidade)} un.`}
          {` · ${formatCurrency(leg.valor)}`}
        </span>
      ))}
    </span>
  );
}

/** O evento aberto: campos, quem pediu e aprovou, anulação e os lançamentos por livro. */
export function AssetEventDetail({
  eventId,
  version,
  canWrite,
  annulRequestId,
  backHref,
  onChanged,
}: AssetEventDetailProps) {
  const remote = useRemote(assetEventKey(eventId, version), loadDetail);
  const detail = useLastReady(remote);
  const [annulling, setAnnulling] = useState(false);

  const back = (
    <Link href={backHref} className="text-body-md text-primary underline-offset-2 hover:underline">
      ← Todos os eventos de ativos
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
      annulRequestId={annulRequestId}
      annulling={annulling}
      setAnnulling={setAnnulling}
      onChanged={onChanged}
    />
  );
}

interface DetailBodyProps {
  detail: AssetEventDetailData;
  back: ReactNode;
  canWrite: boolean;
  annulRequestId: string | null;
  annulling: boolean;
  setAnnulling: (value: boolean) => void;
  onChanged: () => void;
}

function DetailBody({
  detail,
  back,
  canWrite,
  annulRequestId,
  annulling,
  setAnnulling,
  onChanged,
}: DetailBodyProps) {
  const fields = { anulado_em: detail.anulado_em, pedido_de_anulacao_id: annulRequestId };
  const situation = assetSituation(fields);
  const books = groupByBook(detail.lancamentos);
  const isMaturity = detail.tipo === 'vencimento';
  const by = detail.anulado_por ? ` por ${detail.anulado_por}` : '';
  const why = detail.motivo_da_anulacao ? ` Motivo: ${detail.motivo_da_anulacao}.` : '';
  const annulledText = `Anulado em ${formatInstant(detail.anulado_em)}${by}.${why} Os lançamentos abaixo foram estornados.`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        {back}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-heading-lg text-ink-heading">
              {detail.instrumento} · {detail.tipo_nome}
            </h2>
            <AssetSituationPill event={fields} />
          </div>
          {canAnnulAsset(fields, canWrite) ? (
            <Button variant="secondary" onClick={() => setAnnulling(true)}>
              Anular
            </Button>
          ) : null}
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-4 rounded-lg border border-hairline bg-canvas p-5 shadow-level-1 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label={isMaturity ? 'Vencimento' : 'Data com'}>{formatDate(detail.data_com)}</Fact>
        <Fact label="Pagamento">{formatDate(detail.data_pagamento)}</Fact>
        <Fact label="Valor por unidade">{formatPrecise(detail.valor_por_unidade)}</Fact>
        <Fact label="Registrado em">{formatInstant(detail.registrado_em)}</Fact>
        <Fact label="Pedido e aprovação">{assetOriginLabel(detail)}</Fact>
        {detail.nota ? <Fact label="Nota">{detail.nota}</Fact> : null}
      </dl>

      {situation === 'annul_pending' ? (
        <p role="status" className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
          O pedido de anulação aguarda aprovação de outra pessoa.{' '}
          <Link href={APPROVALS_ROUTE} className="text-primary underline-offset-2 hover:underline">
            Abrir Aprovações
          </Link>
        </p>
      ) : null}
      {situation === 'annulled' ? (
        <p
          role="status"
          className="tnum rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink"
        >
          {annulledText}
        </p>
      ) : null}

      <section aria-label="Lançamentos por livro" className="flex flex-col gap-4">
        <h3 className="text-heading-md text-ink-heading">Lançamentos por livro</h3>
        {books.length === 0 ? (
          <EmptyState title="Sem lançamentos no livro">
            Este evento ainda não gerou lançamentos.
          </EmptyState>
        ) : (
          books.map((book) => (
            <div key={book.classId} className="flex flex-col gap-2">
              <h4 className="text-body-md font-medium text-ink-secondary">{book.label}</h4>
              <DataTable<AssetEntry>
                caption={`Lançamentos de ${book.label}`}
                rows={book.entries}
                getRowKey={(row) => row.id}
                maxHeight={320}
                columns={[
                  {
                    key: 'data',
                    header: 'Data',
                    numeric: true,
                    render: (row) => formatDate(row.data),
                  },
                  { key: 'tipo', header: 'Tipo', render: (row) => entryTypeLabel(row.tipo) },
                  { key: 'descricao', header: 'Descrição', render: (row) => row.descricao },
                  { key: 'pernas', header: 'Pernas', render: legsText },
                  {
                    key: 'estorno',
                    header: '',
                    render: (row) => (row.estornado ? <Pill tone="gold">Estornado</Pill> : null),
                  },
                ]}
              />
            </div>
          ))
        )}
      </section>

      {annulling ? (
        <AssetAnnulModal
          key={detail.id}
          event={detail}
          onClose={() => setAnnulling(false)}
          onDone={onChanged}
        />
      ) : null}
    </div>
  );
}
