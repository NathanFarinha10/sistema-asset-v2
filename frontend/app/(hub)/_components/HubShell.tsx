'use client';

import {
  CheckSquare,
  Cog,
  Contact,
  LayoutDashboard,
  Menu,
  Target,
  Users2,
  type LucideIcon,
} from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { LogoutButton } from '@/modules/management/auth';
import { useAlerts } from '@/modules/task/alerts';
import { Button } from '@/shared/components/ui/Button';
import { CommandPalette } from '@/shared/components/ui/CommandPalette';
import { EmptyState } from '@/shared/components/ui/States';
import { NotificationBell } from '@/shared/components/ui/NotificationBell';
import { SectionBand } from '@/shared/components/ui/SectionBand';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { Sidebar } from '@/shared/components/ui/Sidebar';
import { SubTabs } from '@/shared/components/ui/Tabs';
import { UserMenu } from '@/shared/components/ui/UserMenu';
import {
  bandGroups,
  bandPageId,
  DEV_PANEL,
  DEV_PANEL_PREFIX,
  findDevPageByPath,
  findFlow,
  findPageByPath,
  findSectionByPath,
  isDevPanelPath,
  pageViews,
  SECTIONS,
} from '@/shared/config/navigation';
import { parseUrlContext, toSearchParams, withContext } from '@/shared/lib/urlContext';
import { useSidebarCollapsed } from '@/shared/lib/useSidebarCollapsed';
import type { SearchItem } from '@/shared/utils/search';

import { searchRegistry } from '../_lib/registrySearch';

// Os ícones do JSON, pelo nome do lucide.
const SECTION_ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  CheckSquare,
  Contact,
  Target,
  Cog,
  Users2,
};

export interface HubShellProps {
  /** Seções que o papel ativo vê, na ordem fixa, com a rota de entrada de cada uma. */
  visibleSections: { id: string; entryRoute: string }[];
  /** Páginas que o papel ativo não vê: somem da faixa e abrem como restritas. */
  hiddenPageIds: string[];
  searchItems: SearchItem[];
  user: { name: string; roleLabel: string };
  /** Sem autenticação (desenvolvimento) não há sessão para encerrar. */
  showLogout: boolean;
  /** Tem o papel Desenvolvimento: o Painel de Desenvolvimento mostra a faixa com as páginas. */
  canSeeDevPanel: boolean;
  children: ReactNode;
}

/**
 * A casca de toda tela (arquitetura de páginas › A casca): barra lateral (recolhida por padrão),
 * faixa da seção com só as páginas e o círculo do usuário no canto superior direito, conteúdo,
 * busca Ctrl+K (telas e dados do Cadastro) e o painel do fluxo guiado aberto por `?fluxo=`.
 */
export function HubShell({
  visibleSections,
  hiddenPageIds,
  searchItems,
  user,
  showLogout,
  canSeeDevPanel,
  children,
}: HubShellProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  // O menu do celular fica aberto só na página em que foi aberto: navegar o fecha.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = drawerPath === pathname;

  const context = parseUrlContext(searchParams);
  const section = findSectionByPath(pathname);
  const activePage = findPageByPath(pathname)?.page ?? null;
  const flow = findFlow(context.flow);
  const alerts = useAlerts();

  const hiddenPages = new Set(hiddenPageIds);
  const entryRoutes = new Map(visibleSections.map((item) => [item.id, item.entryRoute]));
  const sections = SECTIONS.filter((item) => entryRoutes.has(item.id)).map((item) => {
    const Icon = SECTION_ICONS[item.icon] ?? LayoutDashboard;
    return {
      id: item.id,
      label: item.label,
      href: withContext(entryRoutes.get(item.id) ?? item.entryRoute, context),
      icon: <Icon size={18} aria-hidden="true" />,
    };
  });

  const replaceContext = (next: Partial<typeof context>) => {
    const query = toSearchParams({ ...context, ...next }).toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  };

  const openSearchItem = (item: SearchItem) => {
    const flowPrefix = '?fluxo=';
    if (item.href.startsWith(flowPrefix)) {
      replaceContext({ flow: item.href.slice(flowPrefix.length) });
      return;
    }
    router.push(withContext(item.href, context));
  };

  const groups = section
    ? bandGroups(section)
        .map((group) => ({
          label: group.label,
          pages: group.pages
            .filter((page) => !hiddenPages.has(page.id))
            .map((page) => ({
              id: page.id,
              label: page.bandLabel ?? page.label,
              href: withContext(page.route, context),
              comingSoon: page.comingSoon,
            })),
        }))
        .filter((group) => group.pages.length > 0)
    : [];
  // A página que o papel não vê abre como restrita, no lugar do conteúdo.
  const restricted = activePage !== null && hiddenPages.has(activePage.id);

  // As visões da página (Fundos · Gestoras; Esteira · Ideias…), no topo do conteúdo.
  const views = activePage ? pageViews(activePage) : [];

  // O Painel de Desenvolvimento fica fora das seis seções: a faixa dele só aparece para quem
  // tem o papel; os demais veem só o aviso de sem permissão.
  const devBand =
    !section && canSeeDevPanel && isDevPanelPath(pathname)
      ? {
          activePageId: findDevPageByPath(pathname)?.id ?? null,
          groups: [
            {
              label: null,
              pages: DEV_PANEL.pages.map((page) => ({
                id: page.id,
                label: page.label,
                href: page.route,
                comingSoon: page.comingSoon,
              })),
            },
          ],
        }
      : null;

  // O sino mostra os alertas de quem está logado: o que é dele ou foi criado por ele (27/11/2026).
  const controls = (
    <NotificationBell
      items={alerts.items}
      unreadCount={alerts.unreadCount}
      loading={alerts.loading}
      error={alerts.error}
      onOpenChange={(open) => {
        if (open) alerts.refresh();
      }}
      onOpenItem={(item) => alerts.markRead(item.id)}
      onItemAction={(item, actionId) => void alerts.actOnItem(item.id, actionId)}
      onMarkAllRead={alerts.markAllRead}
      onClearRead={alerts.clearRead}
    />
  );

  // O usuário é o círculo no canto superior direito (pedido de 26/11/2026). O Painel de
  // Desenvolvimento vai no mesmo menu e só aparece para quem tem o papel (ADR 0009, adendo).
  const controlsWithUser = (
    <>
      {controls}
      <UserMenu
        name={user.name}
        roleLabel={user.roleLabel}
        accountHref="/conta"
        devPanel={
          canSeeDevPanel
            ? { href: DEV_PANEL_PREFIX, label: DEV_PANEL.label, active: isDevPanelPath(pathname) }
            : undefined
        }
        logout={showLogout ? <LogoutButton menu /> : undefined}
      />
    </>
  );

  const sidebar = (
    <Sidebar
      sections={sections}
      activeId={section?.id ?? null}
      onSearch={() => setSearchOpen(true)}
      collapsed={collapsed}
      onToggleCollapsed={toggleCollapsed}
    />
  );
  // No celular o menu é uma gaveta: sempre aberto por inteiro, sem o botão de recolher.
  const drawerSidebar = (
    <Sidebar
      sections={sections}
      activeId={section?.id ?? null}
      onSearch={() => {
        setDrawerPath(null);
        setSearchOpen(true);
      }}
    />
  );

  return (
    <div className="flex h-screen overflow-hidden bg-canvas-soft text-ink print:block print:h-auto print:overflow-visible">
      <div className="hidden lg:block print:hidden">{sidebar}</div>

      {drawerOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          {drawerSidebar}
          <button
            type="button"
            aria-label="Fechar menu"
            className="flex-1 cursor-default bg-shadow-navy/40"
            onClick={() => setDrawerPath(null)}
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-hairline bg-canvas px-4 py-2 lg:hidden print:hidden">
          <button
            type="button"
            aria-label="Abrir menu"
            onClick={() => setDrawerPath(pathname)}
            className="flex size-9 items-center justify-center rounded-md text-ink-secondary hover:bg-canvas-soft"
          >
            <Menu size={20} />
          </button>
          <span className="text-body-md font-semibold tracking-[0.2em] text-ink-heading">
            HIGHPAR
          </span>
        </div>

        {/* Na impressão (Gerar PDF da ata e do parecer) só o documento sai: sem barra nem faixa. */}
        {section ? (
          <div className="print:hidden">
            <SectionBand
              sectionLabel={section.label}
              groups={groups}
              activePageId={activePage ? bandPageId(activePage) : null}
              controls={controlsWithUser}
            />
          </div>
        ) : null}
        {devBand ? (
          <div className="print:hidden">
            <SectionBand
              sectionLabel={DEV_PANEL.label}
              groups={devBand.groups}
              activePageId={devBand.activePageId}
              controls={controlsWithUser}
            />
          </div>
        ) : null}
        {/* Página sem faixa (a conta, o aviso do Painel de Desenvolvimento): o círculo fica no
            mesmo canto, numa linha só dele. */}
        {!section && !devBand ? (
          <div className="flex items-center justify-end gap-4 border-b border-hairline bg-canvas px-8 py-2 print:hidden">
            {controlsWithUser}
          </div>
        ) : null}

        {/* `relative`: o que é absoluto dentro do conteúdo (as legendas `sr-only` das tabelas)
            se posiciona aqui, e não na página, que senão rola além da casca. */}
        <main className="relative flex-1 overflow-y-auto print:overflow-visible">
          <div className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-8">
            {views.length > 0 && activePage ? (
              <SubTabs
                label={`Visões de ${views[0].label}`}
                activeId={activePage.id}
                className="mb-4 print:hidden"
                items={views.map((view) => ({
                  id: view.id,
                  label: view.label,
                  href: withContext(view.route, context),
                }))}
              />
            ) : null}
            {restricted ? (
              <EmptyState title="Você não tem acesso a esta página">
                O Administrador definiu que o seu papel não vê {activePage?.label}. Se precisar,
                fale com ele.
              </EmptyState>
            ) : (
              children
            )}
          </div>
        </main>
      </div>

      <CommandPalette
        items={searchItems}
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onSelect={openSearchItem}
        onRemoteSearch={searchRegistry}
      />

      <SidePanel
        open={flow !== null}
        onClose={() => replaceContext({ flow: null })}
        title={flow?.label ?? ''}
        steps={flow?.steps}
        currentStep={0}
        footer={
          <>
            <Button variant="ghost" onClick={() => replaceContext({ flow: null })}>
              Fechar
            </Button>
            <span title="Em construção">
              <Button variant="primary" disabled>
                Continuar
              </Button>
            </span>
          </>
        }
      >
        <p className="text-body-md text-ink">
          Rascunho do fluxo guiado. Os passos acima são os previstos; o conteúdo de cada um entra
          pelo protocolo de migração.
        </p>
        <p className="mt-3 text-caption text-ink-mute">
          Este painel abre sobre a página atual, sem trocar de tela, e pode ser aberto por link (
          <code>?fluxo={flow?.id}</code>).
        </p>
      </SidePanel>
    </div>
  );
}
