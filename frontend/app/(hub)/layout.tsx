import { Suspense } from 'react';

import {
  AUTH_DISABLED,
  canAccessDevPanel,
  canAccessSection,
  ROLE_LABELS,
  SessionGuard,
} from '@/modules/management/auth';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { allPages, DEV_PANEL, FLOWS, SECTIONS, type SectionId } from '@/shared/config/navigation';
import type { SearchItem } from '@/shared/utils/search';

import { HubShell } from './_components/HubShell';
import { getHubContext } from './_lib/hubContext';

// O que a busca Ctrl+K encontra sem ir à API: toda página e os fluxos guiados. Os fundos, ativos,
// emissores e pessoas vêm da API, na própria paleta (_lib/registrySearch). As páginas do Painel
// de Desenvolvimento só entram para quem tem o papel.
function buildSearchItems(visibleSectionIds: string[], withDevPanel: boolean): SearchItem[] {
  const pages = allPages()
    .filter(({ section }) => visibleSectionIds.includes(section.id))
    .map(({ section, page }) => ({
      id: `page-${page.id}`,
      label: page.label,
      group: 'Telas',
      href: page.route,
      keywords: section.label,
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
  return [...pages, ...devPages, ...flows];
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
