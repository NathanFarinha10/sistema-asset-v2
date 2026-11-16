'use client';

import {
  Bell,
  CheckSquare,
  Cog,
  Contact,
  LayoutDashboard,
  Menu,
  Target,
  UserRound,
  Users2,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { LogoutButton } from '@/modules/management/auth';
import { listDesks } from '@/modules/management/people-org';
import { Button } from '@/shared/components/ui/Button';
import { CommandPalette } from '@/shared/components/ui/CommandPalette';
import { MesaSelector } from '@/shared/components/ui/MesaSelector';
import { ReferenceDatePicker } from '@/shared/components/ui/ReferenceDatePicker';
import { SectionBand } from '@/shared/components/ui/SectionBand';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { Sidebar } from '@/shared/components/ui/Sidebar';
import {
  bandGroups,
  DESKS,
  findFlow,
  findPageByPath,
  findSectionByPath,
  SECTIONS,
} from '@/shared/config/navigation';
import { parseUrlContext, todayIso, toSearchParams, withContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import type { SearchItem } from '@/shared/utils/search';

const loadDesks = () => listDesks();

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
  /** Seções que o papel ativo pode ver, na ordem fixa. */
  visibleSectionIds: string[];
  searchItems: SearchItem[];
  user: { name: string; roleLabel: string };
  /** Sem autenticação (desenvolvimento) não há sessão para encerrar. */
  showLogout: boolean;
  children: ReactNode;
}

/**
 * A casca de toda tela (arquitetura de páginas › A casca): barra lateral, faixa da seção com
 * mesa e data, conteúdo, busca Ctrl+K e o painel do fluxo guiado aberto por `?fluxo=`.
 */
export function HubShell({
  visibleSectionIds,
  searchItems,
  user,
  showLogout,
  children,
}: HubShellProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  // O menu do celular fica aberto só na página em que foi aberto: navegar o fecha.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = drawerPath === pathname;

  const parsed = parseUrlContext(searchParams);
  const today = todayIso();
  const section = findSectionByPath(pathname);

  // As mesas são dado (ADR 0012). Até a lista chegar, valem as da navegação; depois, a mesa
  // que não existe mais é descartada, e a faixa mostra as ferramentas pela especialidade.
  const desks = useRemote(section?.hasDeskSelector ? 'mesas-da-casa' : null, loadDesks);
  const deskList = desks?.status === 'ready' ? desks.data : null;
  const selectedDesk = deskList?.find((desk) => desk.slug === parsed.desk) ?? null;
  const context = deskList && parsed.desk && !selectedDesk ? { ...parsed, desk: null } : parsed;
  const deskOptions = deskList
    ? deskList.map((desk) => ({ id: desk.slug, label: desk.name }))
    : DESKS;
  const deskSpecialty = selectedDesk?.specialty ?? context.desk;
  const activePage = findPageByPath(pathname)?.page ?? null;
  const flow = findFlow(context.flow);

  const sections = SECTIONS.filter((item) => visibleSectionIds.includes(item.id)).map((item) => {
    const Icon = SECTION_ICONS[item.icon] ?? LayoutDashboard;
    return {
      id: item.id,
      label: item.label,
      href: withContext(item.entryRoute, context),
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
    ? bandGroups(section, deskSpecialty).map((group) => ({
        label: group.label,
        pages: group.pages.map((page) => ({
          id: page.id,
          label: page.label,
          href: withContext(page.route, context),
          comingSoon: page.comingSoon,
        })),
      }))
    : [];

  const controls = (
    <>
      {section?.hasDeskSelector ? (
        <MesaSelector
          mesas={deskOptions}
          value={context.desk}
          onChange={(desk) => replaceContext({ desk })}
        />
      ) : null}
      {section?.hasReferenceDate ? (
        <ReferenceDatePicker
          value={context.referenceDate ?? today}
          today={today}
          onChange={(date) => replaceContext({ referenceDate: date === today ? null : date })}
          knownAt={context.knownAt}
          onKnownAtChange={(knownAt) => replaceContext({ knownAt })}
        />
      ) : null}
      <span title="Em construção">
        <button
          type="button"
          disabled
          aria-label="Notificações (em construção)"
          className="flex size-8 items-center justify-center rounded-full text-ink-mute disabled:cursor-not-allowed"
        >
          <Bell size={18} />
        </button>
      </span>
    </>
  );

  const userMenu = (
    <div className="flex flex-col gap-2">
      <Link
        href="/conta"
        className="flex items-center gap-2 rounded-md px-2 py-1.5 text-body-md text-sidebar-ink hover:bg-sidebar-active/50"
      >
        <UserRound size={16} aria-hidden="true" />
        {collapsed ? (
          <span className="sr-only">Minha conta</span>
        ) : (
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate">{user.name}</span>
            <span className="truncate text-caption text-sidebar-ink-mute">{user.roleLabel}</span>
          </span>
        )}
      </Link>
      {showLogout ? <LogoutButton compact /> : null}
    </div>
  );

  const sidebar = (
    <Sidebar
      sections={sections}
      activeId={section?.id ?? null}
      onSearch={() => setSearchOpen(true)}
      userMenu={userMenu}
      collapsed={collapsed}
      onToggleCollapsed={() => setCollapsed((value) => !value)}
    />
  );

  return (
    <div className="flex h-screen overflow-hidden bg-canvas-soft text-ink">
      <div className="hidden lg:block">{sidebar}</div>

      {drawerOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          {sidebar}
          <button
            type="button"
            aria-label="Fechar menu"
            className="flex-1 cursor-default bg-shadow-navy/40"
            onClick={() => setDrawerPath(null)}
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-hairline bg-canvas px-4 py-2 lg:hidden">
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

        {section ? (
          <SectionBand
            sectionLabel={section.label}
            groups={groups}
            activePageId={activePage?.id ?? null}
            controls={controls}
          />
        ) : null}

        {/* `relative`: o que é absoluto dentro do conteúdo (as legendas `sr-only` das tabelas)
            se posiciona aqui, e não na página, que senão rola além da casca. */}
        <main className="relative flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-8">{children}</div>
        </main>
      </div>

      <CommandPalette
        items={searchItems}
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onSelect={openSearchItem}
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
