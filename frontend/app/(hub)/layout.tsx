import { Suspense } from 'react';

import { EXAMPLE_ENTITIES, exampleEntityHref } from '@/modules/investment/examples';
import {
  AUTH_DISABLED,
  canAccessDevPanel,
  canAccessSection,
  ROLE_LABELS,
  SessionGuard,
} from '@/modules/management/auth';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import {
  allPages,
  DEV_PANEL,
  findEntity,
  FLOWS,
  SECTIONS,
  type SectionId,
} from '@/shared/config/navigation';
import type { SearchItem } from '@/shared/utils/search';

import { HubShell } from './_components/HubShell';
import { getHubContext } from './_lib/hubContext';

// O que a busca Ctrl+K encontra: toda página, as ferramentas das mesas, as entidades de
// exemplo e os fluxos guiados (estrutura-inicial.md › Pronto quando). As páginas do Painel de
// Desenvolvimento só entram para quem tem o papel.
function buildSearchItems(visibleSectionIds: string[], withDevPanel: boolean): SearchItem[] {
  const pages = allPages()
    .filter(({ section }) => visibleSectionIds.includes(section.id))
    .flatMap(({ section, page }) => [
      {
        id: `page-${page.id}`,
        label: page.label,
        group: 'Telas',
        href: page.route,
        keywords: section.label,
      },
      ...(page.tools ?? []).map((tool) => ({
        id: `tool-${tool.route}`,
        label: tool.label,
        group: 'Ferramentas das mesas',
        href: tool.route,
        keywords: page.label,
      })),
    ]);
  const entities = EXAMPLE_ENTITIES.map((entity) => ({
    id: `entity-${entity.type}-${entity.id}`,
    label: entity.name,
    group: 'Entidades (exemplo)',
    href: exampleEntityHref(entity),
    keywords: `${findEntity(entity.type)?.label ?? ''} exemplo`,
  }));
  const flows = FLOWS.map((flow) => ({
    id: `flow-${flow.id}`,
    label: flow.label,
    group: 'Ações',
    href: `?fluxo=${flow.id}`,
    keywords: 'fluxo guiado',
  }));
  const devPages = withDevPanel
    ? DEV_PANEL.pages.map((page) => ({
        id: `dev-${page.id}`,
        label: page.label,
        group: 'Telas',
        href: page.route,
        keywords: DEV_PANEL.label,
      }))
    : [];
  return [...pages, ...devPages, ...entities, ...flows];
}

export default async function HubLayout({ children }: { children: React.ReactNode }) {
  const { session, role } = await getHubContext();
  const visibleSectionIds = SECTIONS.map((section) => section.id).filter((id) =>
    canAccessSection(role, id as SectionId)
  );
  const canSeeDevPanel = canAccessDevPanel(session.roles);

  return (
    <>
      {/* Sem autenticação não há sessão para vigiar nem 401 para tratar. */}
      {AUTH_DISABLED ? null : <SessionGuard />}
      <Suspense fallback={<LoadingSkeleton />}>
        <HubShell
          visibleSectionIds={visibleSectionIds}
          searchItems={buildSearchItems(visibleSectionIds, canSeeDevPanel)}
          user={{ name: session.name, roleLabel: ROLE_LABELS[role] }}
          showLogout={!AUTH_DISABLED}
          canSeeDevPanel={canSeeDevPanel}
        >
          {children}
        </HubShell>
      </Suspense>
    </>
  );
}
