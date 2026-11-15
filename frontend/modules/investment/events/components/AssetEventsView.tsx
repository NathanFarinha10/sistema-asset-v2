'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PartialDataBanner,
} from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { AssetEvent } from '../schemas/assetEvents.schemas';
import { getAssetOverview } from '../services/assetEvents.service';
import { assetOriginLabel, assetOverviewKey, pendingRequestsText } from '../utils/assetEvents';
import { APPROVALS_ROUTE, formatPrecise, hrefWith } from '../utils/events';

import { AssetEventDetail } from './AssetEventDetail';
import { AssetSituationPill } from './AssetSituationPill';
import { NewAssetEventModal } from './NewAssetEventModal';

/** A chave (`assets#n`) leva a versão: escrever muda a versão e recarrega. */
const loadOverview = () => getAssetOverview();

export interface AssetEventsViewProps {
  /** Lançar e anular evento de ativo: ambos abrem um pedido de aprovação. */
  canWrite: boolean;
}

/**
 * Aba "Eventos de ativos" (fase B): rendimento, juros, amortização e vencimento, um evento por
 * ativo. Na aprovação, cada livro aberto que tinha o ativo no fim da data com recebe os
 * lançamentos; a tela só lê o resultado.
 */
export function AssetEventsView({ canWrite }: AssetEventsViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const eventId = params.get('evento') ?? '';
  const [version, setVersion] = useState(0);
  const [launching, setLaunching] = useState(false);

  const remote = useRemote(assetOverviewKey(version), loadOverview);
  const overview = useLastReady(remote);

  const search = params.toString();
  const reload = () => setVersion((v) => v + 1);
  const open = (id: string) =>
    router.replace(hrefWith(pathname, search, { evento: id }), { scroll: false });

  return (
    <div className="flex flex-col gap-4">
      {canWrite && overview ? (
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => setLaunching(true)}>
            Lançar evento de ativo
          </Button>
        </div>
      ) : null}

      <p className="rounded-lg border border-hairline bg-canvas-soft px-4 py-3 text-body-md text-ink-secondary">
        O evento de ativo é registrado e aprovado, nunca inferido da queda do preço. Na aprovação,
        cada livro aberto que tinha o ativo no fim da data com recebe os lançamentos no livro de
        transações. Anular um evento também pede aprovação e estorna esses lançamentos.
      </p>

      {!overview && remote?.status === 'loading' ? (
        <LoadingSkeleton variant="table" rows={6} />
      ) : null}
      {!overview && remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {overview && overview.pedidos_pendentes > 0 ? (
        <PartialDataBanner>
          <span className="tnum">{pendingRequestsText(overview.pedidos_pendentes)}</span>{' '}
          <Link href={APPROVALS_ROUTE} className="text-primary underline-offset-2 hover:underline">
            Abrir Aprovações
          </Link>
        </PartialDataBanner>
      ) : null}

      {overview && !eventId ? <AssetEventsTable events={overview.eventos} onOpen={open} /> : null}
      {overview && eventId ? (
        <AssetEventDetail
          key={eventId}
          eventId={eventId}
          annulRequestId={
            overview.eventos.find((item) => item.id === eventId)?.pedido_de_anulacao_id ?? null
          }
          version={version}
          canWrite={canWrite}
          backHref={hrefWith(pathname, search, { evento: null })}
          onChanged={reload}
        />
      ) : null}

      {overview && launching ? (
        <NewAssetEventModal
          assets={overview.ativos}
          types={overview.tipos}
          onClose={() => setLaunching(false)}
          onDone={reload}
        />
      ) : null}
    </div>
  );
}

function AssetEventsTable({
  events,
  onOpen,
}: {
  events: AssetEvent[];
  onOpen: (id: string) => void;
}) {
  if (events.length === 0) {
    return (
      <EmptyState title="Nenhum evento de ativo lançado">
        Ainda não há rendimento, juros, amortização ou vencimento lançado para os ativos. Quando o
        primeiro for aprovado, ele aparece aqui.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <DataTable<AssetEvent>
        caption="Eventos de ativos"
        rows={events}
        getRowKey={(row) => row.id}
        onRowClick={(row) => onOpen(row.id)}
        maxHeight={560}
        columns={[
          {
            key: 'data_com',
            header: 'Data com',
            numeric: true,
            render: (row) => formatDate(row.data_com),
          },
          { key: 'ativo', header: 'Ativo', render: (row) => row.instrumento },
          { key: 'tipo', header: 'Tipo', render: (row) => row.tipo_nome },
          {
            key: 'pagamento',
            header: 'Pagamento',
            numeric: true,
            render: (row) => formatDate(row.data_pagamento),
          },
          {
            key: 'valor_unidade',
            header: 'Valor por unidade',
            numeric: true,
            render: (row) => formatPrecise(row.valor_por_unidade),
          },
          {
            key: 'livros',
            header: 'Livros',
            numeric: true,
            render: (row) => formatNumber(row.livros),
          },
          {
            key: 'valor_lancado',
            header: 'Valor lançado',
            numeric: true,
            render: (row) => formatCurrency(row.valor_lancado),
          },
          {
            key: 'situacao',
            header: 'Situação',
            render: (row) => <AssetSituationPill event={row} />,
          },
          { key: 'origem', header: 'Pedido e aprovação', render: (row) => assetOriginLabel(row) },
        ]}
      />
      <p className="text-caption text-ink-mute">
        Clique num evento para ver os lançamentos por livro. O valor lançado soma caixa e a receber,
        inclusive dos lançamentos já estornados.
      </p>
    </div>
  );
}
