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

function ComingSoon() {
  return (
    <span className="rounded-full bg-canvas-soft px-1.5 text-caption text-ink-mute">em breve</span>
  );
}

/**
 * A faixa da seção (DESIGN.md › `section-band`): o nome da seção e as páginas. É ela que
 * cresce, nunca a barra lateral (ADR 0009).
 *
 * Com dois ou mais grupos nomeados, a faixa tem dois níveis: os grupos em cima e, embaixo, só
 * as páginas do grupo ativo. Sem grupos nomeados, as páginas ficam numa linha só.
 */
export function SectionBand({ sectionLabel, groups, activePageId, controls }: SectionBandProps) {
  const named = groups.filter((group) => group.label && group.pages.length > 0);
  const twoLevels = named.length > 1;
  const activeGroup = twoLevels
    ? (named.find((group) => group.pages.some((page) => page.id === activePageId)) ?? null)
    : null;
  const pages = twoLevels ? (activeGroup?.pages ?? []) : groups.flatMap((group) => group.pages);

  return (
    <div className="border-b border-hairline bg-canvas">
      <div className="flex flex-wrap items-center justify-between gap-3 px-8 pt-3">
        <span className="text-heading-md text-ink-heading">{sectionLabel}</span>
        {controls ? <div className="flex flex-wrap items-center gap-4">{controls}</div> : null}
      </div>

      {twoLevels ? (
        <nav aria-label={`Grupos de ${sectionLabel}`} className="overflow-x-auto px-8">
          <ul className="flex min-w-max items-center gap-7">
            {named.map((group) => {
              const active = group === activeGroup;
              return (
                <li key={group.label}>
                  <Link
                    href={group.pages[0].href}
                    aria-current={active ? 'true' : undefined}
                    className={cn(
                      'inline-block border-b-2 py-2.5 text-body-md whitespace-nowrap transition-colors',
                      active
                        ? 'border-gold font-medium text-ink-heading'
                        : 'border-transparent text-ink-secondary hover:text-ink-heading'
                    )}
                  >
                    {group.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}

      {twoLevels ? (
        pages.length > 0 ? (
          <nav
            aria-label={`Páginas de ${activeGroup?.label ?? sectionLabel}`}
            className="overflow-x-auto border-t border-hairline bg-canvas-soft/60 px-8 py-2"
          >
            <ul className="flex min-w-max items-center gap-1.5">
              {pages.map((page) => {
                const active = page.id === activePageId;
                return (
                  <li key={page.id}>
                    <Link
                      href={page.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-body-md whitespace-nowrap transition-colors',
                        active
                          ? 'bg-primary-subdued font-medium text-primary'
                          : 'text-ink-secondary hover:bg-canvas hover:text-ink-heading',
                        page.comingSoon && !active && 'text-ink-mute'
                      )}
                    >
                      {page.label}
                      {page.comingSoon ? <ComingSoon /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null
      ) : (
        <nav aria-label={`Páginas de ${sectionLabel}`} className="overflow-x-auto px-8">
          <ul className="flex min-w-max items-end gap-5 pt-2">
            {pages.map((page) => {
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
                    {page.comingSoon ? <ComingSoon /> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}
