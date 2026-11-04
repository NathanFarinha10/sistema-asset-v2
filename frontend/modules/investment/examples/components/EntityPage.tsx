import { notFound } from 'next/navigation';

import { ContextPanel } from '@/shared/components/ui/ContextPanel';
import { DraftActions, DraftCard } from '@/shared/components/ui/DraftCard';
import { EntityHeader } from '@/shared/components/ui/EntityHeader';
import { ExampleBadge, Pill } from '@/shared/components/ui/Pill';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { SubTabs, Tabs } from '@/shared/components/ui/Tabs';
import {
  DESKS,
  findEntity,
  tabsForEntity,
  type EntityTypeId,
  type TabId,
} from '@/shared/config/navigation';
import { toSlug } from '@/shared/utils/slug';

import { TAB_CONTENT } from '../data/tabContent';
import { exampleBreadcrumb, exampleEntityHref, findExampleEntity } from '../utils/entities';
import { FiguresWithProvenance } from './FiguresWithProvenance';

export interface EntityPageProps {
  entityType: EntityTypeId;
  id: string;
  tab: string;
  subTab?: string;
  /** Query atual (data, mesa), levada para os links das abas. */
  query?: string;
}

// A ação principal de cada tipo, como rascunho. Uma por tela.
const PRIMARY_ACTION: Record<EntityTypeId, string> = {
  gestora: 'Exportar',
  fundo: 'Lançar evento',
  classe: 'Aplicação ou resgate',
  ativo: 'Nova operação',
  lastro: 'Lançar evento',
  emissor: 'Exportar',
  portfolio: 'Exportar',
  cotista: 'Aplicação ou resgate',
};

/**
 * A página de entidade (arquitetura de páginas › Página de entidade): caminho, cabeçalho,
 * números-chave, as abas do tipo, sub-abas e painel de contexto. No rascunho, só com a
 * entidade de exemplo de cada tipo.
 */
export function EntityPage({ entityType, id, tab, subTab, query = '' }: EntityPageProps) {
  const definition = findEntity(entityType);
  const entity = findExampleEntity(entityType, id);
  if (!definition || !entity || !definition.tabs.includes(tab)) notFound();

  const suffix = query ? `?${query}` : '';
  const tabs = tabsForEntity(definition).map((item) => ({
    id: item.id,
    label: item.label,
    href: `${exampleEntityHref(entity, item.id)}${suffix}`,
  }));
  const activeTab = tabsForEntity(definition).find((item) => item.id === tab);
  const subTabLabels = definition.subTabs[tab] ?? [];
  const activeSubTab = subTab ?? (subTabLabels[0] ? toSlug(subTabLabels[0]) : undefined);
  if (subTab && !subTabLabels.some((label) => toSlug(label) === subTab)) notFound();
  const deskLabel = DESKS.find((desk) => desk.id === entity.desk)?.label;
  const content = TAB_CONTENT[entityType][tab as TabId] ?? '';

  return (
    <div className="flex gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <EntityHeader
          path={exampleBreadcrumb(entity)}
          name={entity.name}
          seals={
            <>
              <Pill>{definition.label}</Pill>
              <Pill>{entity.category}</Pill>
              {deskLabel ? <Pill>{deskLabel}</Pill> : null}
              <StatusSeal status={entity.status} />
              <ExampleBadge />
            </>
          }
          primaryAction={<DraftActions actions={[PRIMARY_ACTION[entityType]]} />}
        />

        <FiguresWithProvenance figures={entity.figures} owner={entity.name} />

        <Tabs items={tabs} activeId={tab} label={`Abas de ${entity.name}`} />

        {subTabLabels.length > 0 ? (
          <SubTabs
            label={`Sub-abas de ${activeTab?.label ?? ''}`}
            activeId={activeSubTab ?? ''}
            items={subTabLabels.map((label) => ({
              id: toSlug(label),
              label,
              href: `${exampleEntityHref(entity, tab)}/${toSlug(label)}${suffix}`,
            }))}
          />
        ) : null}

        <div className="flex flex-col gap-2">
          <h2 className="text-heading-lg text-ink-heading">
            {activeTab?.label}
            {activeSubTab
              ? ` › ${subTabLabels.find((label) => toSlug(label) === activeSubTab)}`
              : ''}
          </h2>
          <p className="text-body-lg text-ink-mute">{activeTab?.question}</p>
        </div>
        <DraftCard title="O que esta aba vai mostrar" content={content} />
      </div>

      <ContextPanel
        sections={[
          { title: 'Quem detém', items: entity.holders, emptyText: 'Ninguém detém esta entidade.' },
          { title: 'Eventos próximos', items: entity.upcomingEvents, emptyText: 'Nenhum evento.' },
          { title: 'Pendências', items: entity.pending, emptyText: 'Nenhuma pendência aberta.' },
          {
            title: 'Últimas operações',
            items: entity.lastOperations,
            emptyText: 'Nenhuma operação recente.',
          },
        ]}
      />
    </div>
  );
}
