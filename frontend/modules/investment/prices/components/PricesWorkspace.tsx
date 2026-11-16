'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PartialDataBanner,
} from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import type { PricesOverview } from '../schemas/prices.schemas';
import { getPrices } from '../services/prices.service';
import {
  APPROVALS_ROUTE,
  FILTERS,
  FILTER_LABELS,
  INSTRUMENTS_ROUTE,
  defaultPriceDate,
  emptyListText,
  filterAssets,
  filterCount,
  hrefWith,
  isoDate,
  overviewKey,
  parseFilter,
  parseOverviewKey,
  pendingRequestsText,
  policyText,
  uncatalogedText,
  type PriceFilter,
} from '../utils/prices';

import { AssetPriceDetail } from './AssetPriceDetail';
import { ManualPriceModal } from './ManualPriceModal';
import { PricesTable } from './PricesTable';
import { PricesTotals } from './PricesTotals';

/** A chave (`<versão>#<data>`) leva tudo o que define o recurso: escrever muda a versão. */
const loadOverview = (key: string) => getPrices(parseOverviewKey(key));

const LINK_CLASS = 'text-primary underline-offset-2 hover:underline';

export interface PricesWorkspaceProps {
  title: string;
  question: string;
  /** Informar e anular preço manual (`informar_preco`): ambos abrem um pedido de aprovação. */
  canWrite: boolean;
  /** A data de referência da faixa (`?data=`), enviada nas leituras. */
  asOf: string | null;
}

/** O modal de informar preço aberto: o ativo já escolhido (vazio = nenhum) e a data inicial. */
interface Informing {
  instrumentId: string;
  date: string;
}

/**
 * Operação › Backoffice › Preços: todo ativo da carteira mais recente de cada classe até a data,
 * o preço que a hierarquia escolhe, de qual fonte e com que marca. A tela lê o resultado.
 */
export function PricesWorkspace({ title, question, canWrite, asOf }: PricesWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filter = parseFilter(params.get('filtro'));
  const assetId = params.get('ativo') ?? '';
  const [version, setVersion] = useState(0);
  const [informing, setInforming] = useState<Informing | null>(null);

  const remote = useRemote(overviewKey(version, asOf), loadOverview);
  const overview = useLastReady(remote);

  const search = params.toString();
  const reload = () => setVersion((v) => v + 1);
  const go = (change: Record<string, string | null>) =>
    router.replace(hrefWith(pathname, search, change), { scroll: false });
  const inform = (instrumentId: string) =>
    setInforming({ instrumentId, date: defaultPriceDate(asOf, isoDate(new Date())) });

  return (
    <section className="flex flex-col gap-6" aria-label="Preços">
      <PageHeader
        title={title}
        question={question}
        actions={
          canWrite ? (
            <Button variant="primary" disabled={!overview} onClick={() => inform('')}>
              Informar preço
            </Button>
          ) : undefined
        }
      />

      {overview ? (
        <p className="rounded-lg border border-hairline bg-canvas-soft px-4 py-3 text-body-md text-ink-secondary">
          {policyText(overview.politica, overview.data, overview.carteiras)}
        </p>
      ) : null}

      {!overview && remote?.status === 'loading' ? <LoadingSkeleton variant="page" /> : null}
      {!overview && remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {overview && remote?.status === 'error' ? (
        <p role="alert" className="text-body-md text-destructive">
          {remote.message}
        </p>
      ) : null}

      {overview ? <Notices overview={overview} /> : null}

      {overview && !assetId ? (
        <ListView
          overview={overview}
          filter={filter}
          onFilter={(next) => go({ filtro: next === 'todos' ? null : next })}
          onOpen={(id) => go({ ativo: id })}
        />
      ) : null}

      {overview && assetId ? (
        <AssetPriceDetail
          key={assetId}
          instrumentId={assetId}
          asOf={asOf}
          version={version}
          canWrite={canWrite}
          backHref={hrefWith(pathname, search, { ativo: null })}
          onInform={inform}
          onChanged={reload}
        />
      ) : null}

      {overview && informing ? (
        <ManualPriceModal
          assets={overview.ativos}
          initialInstrumentId={informing.instrumentId}
          initialDate={informing.date}
          onClose={() => setInforming(null)}
          onDone={reload}
        />
      ) : null}
    </section>
  );
}

/** Os avisos discretos: linhas sem ativo do cadastro e pedidos de preço aguardando aprovação. */
function Notices({ overview }: { overview: PricesOverview }) {
  const { quantidade, valor } = overview.linhas_sem_cadastro;
  return (
    <>
      {quantidade > 0 ? (
        <PartialDataBanner>
          <span className="tnum">{uncatalogedText(quantidade, valor)}</span>{' '}
          <Link href={INSTRUMENTS_ROUTE} className={LINK_CLASS}>
            Cadastro › Instrumentos
          </Link>
        </PartialDataBanner>
      ) : null}
      {overview.pedidos_pendentes > 0 ? (
        <PartialDataBanner>
          <span className="tnum">{pendingRequestsText(overview.pedidos_pendentes)}</span>{' '}
          <Link href={APPROVALS_ROUTE} className={LINK_CLASS}>
            Abrir Aprovações
          </Link>
        </PartialDataBanner>
      ) : null}
    </>
  );
}

interface ListViewProps {
  overview: PricesOverview;
  filter: PriceFilter;
  onFilter: (filter: PriceFilter) => void;
  onOpen: (instrumentId: string) => void;
}

function ListView({ overview, filter, onFilter, onOpen }: ListViewProps) {
  if (overview.ativos.length === 0) {
    return (
      <EmptyState title="Nenhuma carteira até a data">{emptyListText(overview.data)}</EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <PricesTotals totals={overview.totais} />
      <FilterChips<PriceFilter>
        label="Mostrar"
        value={filter}
        onChange={onFilter}
        options={FILTERS.map((id) => ({
          id,
          label: FILTER_LABELS[id],
          count: filterCount(overview.totais, id),
        }))}
      />
      <PricesTable assets={filterAssets(overview.ativos, filter)} onOpen={onOpen} />
    </div>
  );
}
