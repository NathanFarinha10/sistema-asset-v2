'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import { useRemote } from '@/shared/lib/useRemote';

import type { Area } from '../schemas/pipeline.schemas';
import { getOptions } from '../services/pipeline.service';
import { parsePipelineState, TABS_OF_AREA, withPipelineState } from '../utils/pipelineView';

import { FunnelTab } from './FunnelTab';
import { OperationalTab } from './OperationalTab';
import { StructuringTab } from './StructuringTab';

const loadOptions = () => getOptions();

/**
 * Oportunidades › Investment Solutions, Fundos Discricionários e Relações com Investidores
 * (pacote oportunidades). As duas áreas de fundos têm o mesmo processo: o funil de fundos novos
 * até a proposta, a estruturação e os fundos operados com a meta de captação. Relações com
 * Investidores tem o funil de investidores. A aba e o item aberto ficam na URL.
 */
export function PipelineWorkspace({ area, canEdit }: { area: Area; canEdit: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parsePipelineState(area, params);
  const options = useRemote('opcoes', loadOptions);

  const href = (change: Parameters<typeof withPipelineState>[1]) => {
    const query = withPipelineState(new URLSearchParams(params.toString()), change).toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  const go = (change: Parameters<typeof withPipelineState>[1]) =>
    router.replace(href(change), { scroll: false });

  if (!options || options.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (options.status === 'error') {
    return <ErrorState code={options.code}>{options.message}</ErrorState>;
  }
  return (
    <section className="flex flex-col gap-6">
      {TABS_OF_AREA[area].length > 1 ? (
        <Tabs
          label="Área comercial"
          activeId={state.tab}
          items={TABS_OF_AREA[area].map((t) => ({
            id: t.id,
            label: t.label,
            href: href({ tab: t.id }),
          }))}
        />
      ) : null}
      {state.tab === 'funil' ? (
        <FunnelTab
          area={area}
          options={options.data}
          canEdit={canEdit}
          openId={state.opportunityId}
          onOpen={(opportunityId) => go({ opportunityId })}
          onOpenStructuring={(structuringId) => go({ tab: 'estruturacao', structuringId })}
        />
      ) : null}
      {state.tab === 'estruturacao' ? (
        <StructuringTab
          area={area}
          options={options.data}
          canEdit={canEdit}
          openId={state.structuringId}
          onOpen={(structuringId) => go({ structuringId })}
        />
      ) : null}
      {state.tab === 'fundos' ? (
        <OperationalTab area={area} options={options.data} canEdit={canEdit} />
      ) : null}
    </section>
  );
}
