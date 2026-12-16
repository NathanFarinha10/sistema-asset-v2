'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { FilterChips } from '@/shared/components/ui/FilterChips';

import { parseTab, TAB_LABELS, TAB_PARAMS_RESET, TABS, type Tab } from '../utils/assetEvents';
import { hrefWith } from '../utils/events';

import { AssetEventsView } from './AssetEventsView';
import { QuotaEventsView } from './QuotaEventsView';

export interface EventsWorkspaceProps {
  /** Lançar evento e anular evento: ambos abrem um pedido de aprovação. */
  canWrite: boolean;
}

/**
 * Gestão › Backoffice › Eventos. Fase A: eventos de cota por subclasse. Fase B (`?aba=ativos`):
 * eventos de ativos (rendimento, juros, amortização, vencimento). Em ambas o evento é
 * registrado e aprovado, nunca inferido da queda do preço.
 */
export function EventsWorkspace({ canWrite }: EventsWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = parseTab(params.get('aba'));

  const changeTab = (next: Tab) =>
    router.replace(
      hrefWith(pathname, params.toString(), {
        ...TAB_PARAMS_RESET,
        aba: next === 'cota' ? null : next,
      }),
      { scroll: false }
    );

  return (
    <section className="flex flex-col gap-4" aria-label={TAB_LABELS[tab]}>
      <FilterChips<Tab>
        label="Mostrar"
        value={tab}
        onChange={changeTab}
        options={TABS.map((id) => ({ id, label: TAB_LABELS[id] }))}
      />
      {tab === 'ativos' ? (
        <AssetEventsView canWrite={canWrite} />
      ) : (
        <QuotaEventsView canWrite={canWrite} />
      )}
    </section>
  );
}
