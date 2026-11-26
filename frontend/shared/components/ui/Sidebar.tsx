import Image from 'next/image';
import Link from 'next/link';
import { PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

export interface SidebarSection {
  id: string;
  label: string;
  href: string;
  icon: ReactNode;
}

export interface SidebarProps {
  /** As seis seções macro, na ordem fixa. Nada além delas entra aqui. */
  sections: SidebarSection[];
  activeId: string | null;
  onSearch: () => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  className?: string;
}

/**
 * A "casca escura" (DESIGN.md › Navegação): navy, item ativo com fundo azul e filete dourado e
 * busca no topo. 256px, recolhível para 64px (a casca a abre recolhida). O usuário não mora aqui:
 * é o círculo no canto superior direito (`UserMenu`).
 */
export function Sidebar({
  sections,
  activeId,
  onSearch,
  collapsed = false,
  onToggleCollapsed,
  className,
}: SidebarProps) {
  return (
    <aside
      aria-label="Navegação principal"
      className={cn(
        'flex h-full shrink-0 flex-col bg-sidebar px-3 py-4 text-sidebar-ink transition-[width]',
        collapsed ? 'w-16' : 'w-64',
        className
      )}
    >
      <div className={cn('flex items-center justify-center gap-2 px-2 pb-5', collapsed && 'px-0')}>
        {collapsed ? (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-gold text-heading-md font-semibold text-brand-dark">
            H
          </span>
        ) : (
          // O logotipo da marca, em branco sobre a casca escura (pedido de 16/11/2026).
          <Image
            src="/brand/highpar-logo.png"
            alt="Highpar"
            width={917}
            height={149}
            priority
            className="h-6 w-auto"
          />
        )}
      </div>

      <button
        type="button"
        onClick={onSearch}
        aria-label="Buscar (Ctrl+K)"
        className={cn(
          'mb-5 flex h-9 cursor-pointer items-center gap-2 rounded-md border border-sidebar-active bg-sidebar-active/40 px-3 text-body-md text-sidebar-ink-mute transition-colors hover:text-sidebar-ink',
          collapsed && 'justify-center px-0'
        )}
      >
        <Search size={16} />
        {collapsed ? null : (
          <>
            <span className="flex-1 text-left">Buscar</span>
            <kbd className="rounded-xs border border-sidebar-active px-1.5 text-caption">
              Ctrl K
            </kbd>
          </>
        )}
      </button>

      <nav className="flex-1">
        <ul className="flex flex-col gap-1">
          {sections.map((section) => {
            const active = section.id === activeId;
            return (
              <li key={section.id}>
                <Link
                  href={section.href}
                  aria-current={active ? 'page' : undefined}
                  title={collapsed ? section.label : undefined}
                  className={cn(
                    'relative flex h-9 items-center gap-3 rounded-md px-3 text-body-md transition-colors',
                    collapsed && 'justify-center px-0',
                    active
                      ? 'bg-sidebar-active text-sidebar-ink before:absolute before:top-1.5 before:bottom-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-gold'
                      : 'text-sidebar-ink-mute hover:bg-sidebar-active/50 hover:text-sidebar-ink'
                  )}
                >
                  <span className="shrink-0">{section.icon}</span>
                  {collapsed ? <span className="sr-only">{section.label}</span> : section.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {onToggleCollapsed ? (
        <div className="border-t border-sidebar-active pt-3">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            title={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            className="flex h-8 w-full cursor-pointer items-center justify-center rounded-md text-sidebar-ink-mute hover:bg-sidebar-active/50 hover:text-sidebar-ink"
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>
      ) : null}
    </aside>
  );
}
