import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

export interface ContextSection {
  title: string;
  items: ReactNode[];
  emptyText?: string;
}

export interface ContextPanelProps {
  sections: ContextSection[];
  className?: string;
}

/**
 * Painel lateral de contexto da página de entidade (320px): quem detém, eventos próximos,
 * pendências. Só aparece em tela larga (≥ 1440px).
 */
export function ContextPanel({ sections, className }: ContextPanelProps) {
  return (
    <aside
      aria-label="Contexto"
      className={cn(
        'hidden w-80 shrink-0 flex-col gap-6 border-l border-hairline pl-6 min-[1440px]:flex',
        className
      )}
    >
      {sections.map((section) => (
        <section key={section.title}>
          <h2 className="micro-cap mb-3 text-ink-mute">{section.title}</h2>
          {section.items.length > 0 ? (
            <ul className="flex flex-col gap-2 text-body-md text-ink">
              {section.items.map((item, index) => (
                <li key={index} className="rounded-md border border-hairline bg-canvas px-3 py-2">
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body-md text-ink-mute">{section.emptyText ?? 'Nada por aqui.'}</p>
          )}
        </section>
      ))}
    </aside>
  );
}
