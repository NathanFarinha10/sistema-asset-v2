'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { PipelineWorkspace } from '@/modules/opportunity/pipelines';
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
import { TasksTab } from './TasksTab';

const loadOptions = () => getOptions();

/**
 * Oportunidades › Relações com Investidores (pedido do usuário de 9/12/2026): o painel da
 * prospecção, o fluxo de prospecção, o cadastro de investidores e parceiros, as tarefas de captação
 * e o funil de negócios. A aba, a relação e a tarefa abertas ficam na URL, o que permite o link que
 * Atividades guarda em cada tarefa.
 */
export function RelationsWorkspace({ canEdit }: { canEdit: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseRelationState(params);
  const options = useRemote('opcoes-relacoes', loadOptions);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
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
          onCreate={() => setCreating(true)}
          onChanged={refresh}
        />
      ) : null}
      {state.tab === 'cadastro' ? (
        <RegistryTab
          options={opts}
          canEdit={canEdit}
          version={version}
          openId={state.partyId}
          onOpen={(partyId) => go({ partyId })}
          onCreate={() => setCreating(true)}
        />
      ) : null}
      {state.tab === 'tarefas' ? (
        <TasksTab
          options={opts}
          canEdit={canEdit}
          version={version}
          openTaskId={state.taskId}
          onOpenTask={(taskId) => go({ taskId })}
          onOpenParty={(partyId) => go({ partyId })}
          onChanged={refresh}
        />
      ) : null}
      {state.tab === 'negocios' ? (
        <PipelineWorkspace area="investidores" canEdit={canEdit} />
      ) : null}

      {state.partyId && state.tab !== 'negocios' ? (
        <PartyPanel
          key={state.partyId}
          id={state.partyId}
          options={opts}
          canEdit={canEdit}
          onClose={() => go({ partyId: null })}
          onChanged={refresh}
          onOpenDeals={() => go({ tab: 'negocios' })}
        />
      ) : null}
      {creating ? (
        <PartyFormModal
          options={opts}
          onClose={() => setCreating(false)}
          onSaved={(partyId) => {
            setCreating(false);
            refresh();
            go({ partyId });
          }}
        />
      ) : null}
    </section>
  );
}
