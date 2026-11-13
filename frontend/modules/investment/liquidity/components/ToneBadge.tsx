import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

import type { ChipTone } from '../utils/liquidity';

/**
 * Pressão e falta de cobertura usam terracota (`overdue`), nunca vermelho: o vermelho é só
 * erro e exclusão (DESIGN.md). O alerta se distingue por fundo e pelo texto.
 */
const TONE_CLASSES: Record<ChipTone, string> = {
  neutral: 'border border-hairline bg-canvas text-ink-secondary',
  alert: 'border border-transparent bg-overdue-subdued font-medium text-overdue',
  soft: 'border border-overdue/40 bg-canvas text-overdue',
  muted: 'border border-transparent text-ink-mute',
};

export interface ToneBadgeProps {
  tone: ChipTone;
  children: ReactNode;
  title?: string;
  className?: string;
}

/** Etiqueta compacta com o tom da situação. */
export function ToneBadge({ tone, children, title, className }: ToneBadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        'tnum inline-flex items-center rounded-full px-2 py-0.5 text-caption whitespace-nowrap',
        TONE_CLASSES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
