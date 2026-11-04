import Link from 'next/link';

import { cn } from '@/shared/utils/cn';

export interface TabItem {
  id: string;
  label: string;
  href: string;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  label: string;
  className?: string;
}

/** Abas da página de entidade. A aba é parte do endereço (ADR 0009), por isso são links. */
export function Tabs({ items, activeId, label, className }: TabsProps) {
  return (
    <nav aria-label={label} className={cn('border-b border-hairline', className)}>
      <ul className="-mb-px flex gap-6 overflow-x-auto">
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-block border-b-2 py-3 text-body-md whitespace-nowrap transition-colors',
                  active
                    ? 'border-gold font-medium text-ink-heading'
                    : 'border-transparent text-ink-mute hover:text-ink'
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export interface SubTabsProps {
  items: TabItem[];
  activeId: string;
  label: string;
  className?: string;
}

/** Sub-abas: o que é exclusivo de um tipo entra aqui, nunca como oitava aba. */
export function SubTabs({ items, activeId, label, className }: SubTabsProps) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-block rounded-full px-3 py-1 text-caption transition-colors',
                  active
                    ? 'bg-primary-subdued text-primary'
                    : 'text-ink-mute hover:bg-canvas hover:text-ink'
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
