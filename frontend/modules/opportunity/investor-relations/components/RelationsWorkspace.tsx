'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import { useRemote } from '@/shared/lib/useRemote';

import { getOptions } from '../services/relation.service';
import { parseRelationState, RELATION_TABS, withRelationState } from '../utils/relationView';

import { DashboardTab } from './DashboardTab';
import { PartyFormModal } from './PartyFormModal';
import { PartyPanel } from './PartyPanel';
import { ProspectingTab } from './ProspectingTab';
import { RegistryTab } from './RegistryTab';

const loadOptions = () => getOptions();

/** O que o botão Novo abre: uma prospecção, ou um cadastro direto de Parceiros ou Investidores. */
type Creating = 'prospeccao' | 'parceiros' | 'investidores';

/**
 * Oportunidades › Relações com Investidores: o painel, a prospecção (o funil de investidores e de
 * parceiros) e os dois cadastros, o de Parceiros e o de Investidores. Fechar uma prospecção leva a
 * relação ao cadastro do seu tipo. A aba e a relação abertas ficam na URL.
 */
export function RelationsWorkspace({ canEdit }: { canEdit: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseRelationState(params);
  const options = useRemote('opcoes-relacoes', loadOptions);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState<Creating | null>(null);
  const refresh = () => setVersion((v) => v + 1);

  const href = (change: Parameters<typeof withRelationState>[1]) => {
    const query = withRelationState(new URLSearchParams(params.toString()), change).toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  const go = (change: Parameters<typeof withRelationState>[1]) =>
    router.replace(href(change), { scroll: false });

  if (!options || options.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (options.status === 'error') {
    return <ErrorState code={options.code}>{options.message}</ErrorState>;
  }
  const opts = options.data;
  return (
    <section className="flex flex-col gap-6">
      <Tabs
        label="Relações com Investidores"
        activeId={state.tab}
        items={RELATION_TABS.map((t) => ({ id: t.id, label: t.label, href: href({ tab: t.id }) }))}
      />
      {state.tab === 'painel' ? (
        <DashboardTab version={version} onOpenParty={(partyId) => go({ partyId })} />
      ) : null}
      {state.tab === 'prospeccao' ? (
        <ProspectingTab
          options={opts}
          canEdit={canEdit}
          version={version}
          openId={state.partyId}
          onOpen={(partyId) => go({ partyId })}
          onCreate={() => setCreating('prospeccao')}
          onChanged={refresh}
        />
      ) : null}
      {state.tab === 'parceiros' || state.tab === 'investidores' ? (
        <RegistryTab
          key={state.tab}
          registry={state.tab}
          options={opts}
          canEdit={canEdit}
          version={version}
          openId={state.partyId}
          onOpen={(partyId) => go({ partyId })}
          onCreate={() => setCreating(state.tab as 'parceiros' | 'investidores')}
        />
      ) : null}

      {state.partyId ? (
        <PartyPanel
          key={state.partyId}
          id={state.partyId}
          options={opts}
          canEdit={canEdit}
          onClose={() => go({ partyId: null })}
          onChanged={refresh}
        />
      ) : null}
      {creating ? (
        <PartyFormModal
          options={opts}
          entry={creating}
          onClose={() => setCreating(null)}
          onSaved={(partyId) => {
            setCreating(null);
            refresh();
            go({ partyId });
          }}
        />
      ) : null}
    </section>
  );
}
