import Link from 'next/link';
import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

export interface SectionBandPage {
  id: string;
  label: string;
  href: string;
  comingSoon?: boolean;
}

export interface SectionBandGroup {
  label: string | null;
  pages: SectionBandPage[];
}

export interface SectionBandProps {
  sectionLabel: string;
  groups: SectionBandGroup[];
  activePageId: string | null;
  /** Seletor de mesa e data de referência, à direita. */
  controls?: ReactNode;
}

/**
 * A faixa da seção (DESIGN.md › `section-band`): o nome da seção e as páginas em grupos.
 * É ela que cresce, nunca a barra lateral (ADR 0009).
 */
export function SectionBand({ sectionLabel, groups, activePageId, controls }: SectionBandProps) {
  return (
    <div className="border-b border-hairline bg-canvas">
      <div className="flex flex-wrap items-center justify-between gap-3 px-8 pt-3">
        <span className="text-heading-md text-ink-heading">{sectionLabel}</span>
        {controls ? <div className="flex flex-wrap items-center gap-4">{controls}</div> : null}
      </div>
      <nav aria-label={`Páginas de ${sectionLabel}`} className="overflow-x-auto px-8">
        <ul className="flex min-w-max items-end gap-8">
          {groups.map((group, index) => (
            <li key={group.label ?? `grupo-${index}`} className="flex flex-col gap-1 pt-2">
              {group.label ? <span className="micro-cap text-ink-mute">{group.label}</span> : null}
              <ul className="flex items-center gap-5">
                {group.pages.map((page) => {
                  const active = page.id === activePageId;
                  return (
                    <li key={page.id}>
                      <Link
                        href={page.href}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'inline-flex items-center gap-1.5 border-b-2 py-2.5 text-body-md whitespace-nowrap transition-colors',
                          active
                            ? 'border-gold font-medium text-ink-heading'
                            : 'border-transparent text-ink-secondary hover:text-ink-heading',
                          page.comingSoon && !active && 'text-ink-mute'
                        )}
                      >
                        {page.label}
                        {page.comingSoon ? (
                          <span className="rounded-full bg-canvas-soft px-1.5 text-caption text-ink-mute">
                            em breve
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
