import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

/**
 * Etiqueta. `neutral` para categoria e situação; `gold` para destaque; `overdue` (terracota) para
 * atraso e quebra, nunca vermelho; `tag` (contorno discreto) para a etiqueta de classificação,
 * como a classe de um investidor; `example` marca dado de exemplo do rascunho, para nunca ser
 * confundido com dado real.
 */
export type PillTone = 'neutral' | 'gold' | 'overdue' | 'tag' | 'example';

export interface PillProps {
  tone?: PillTone;
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<PillTone, string> = {
  neutral: 'bg-primary-subdued text-primary',
  gold: 'bg-gold-subdued text-gold-ink',
  overdue: 'bg-overdue-subdued text-overdue',
  tag: 'border border-hairline-input text-ink-secondary',
  example: 'border border-dashed border-gold bg-gold-subdued text-gold-ink',
};

export function Pill({ tone = 'neutral', children, className }: PillProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption whitespace-nowrap',
        TONE_CLASSES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/** Selo que acompanha todo dado de exemplo do rascunho. */
export function ExampleBadge({ className }: { className?: string }) {
  return (
    <Pill tone="example" className={className}>
      exemplo
    </Pill>
  );
}
