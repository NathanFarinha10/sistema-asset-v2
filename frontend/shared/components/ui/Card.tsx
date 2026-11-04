import type { HTMLAttributes, ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

/** `default` é o cartão branco; `cream` muda a leitura; `featured` é o único destaque escuro da tela. */
export type CardTone = 'default' | 'cream' | 'featured';

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  tone?: CardTone;
  padded?: boolean;
  children?: ReactNode;
}

const TONE_CLASSES: Record<CardTone, string> = {
  default: 'border border-hairline bg-canvas text-ink shadow-level-1',
  cream: 'bg-canvas-cream text-ink',
  featured: 'bg-brand-dark text-on-primary dark:bg-sidebar',
};

export function Card({
  title,
  description,
  actions,
  tone = 'default',
  padded = true,
  className,
  children,
  ...props
}: CardProps) {
  const hasHeader = Boolean(title || description || actions);
  return (
    <section
      className={cn('rounded-lg', TONE_CLASSES[tone], padded && 'p-6', className)}
      {...props}
    >
      {hasHeader ? (
        <header className={cn('flex items-start justify-between gap-4', children ? 'mb-4' : '')}>
          <div>
            {title ? (
              <h3
                className={cn(
                  'text-heading-md',
                  tone === 'featured' ? 'text-on-primary' : 'text-ink-heading'
                )}
              >
                {title}
              </h3>
            ) : null}
            {description ? (
              <p
                className={cn(
                  'mt-1 text-body-md',
                  tone === 'featured' ? 'text-sidebar-ink-mute' : 'text-ink-mute'
                )}
              >
                {description}
              </p>
            ) : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}
