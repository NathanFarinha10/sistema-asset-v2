import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

import type { ChipTone } from '../utils/liabilities';

/** Cadastro parcial usa terracota (`overdue`), nunca vermelho: o vermelho é só erro e exclusão. */
const TONE_CLASSES: Record<ChipTone, string> = {
  alert: 'border border-transparent bg-overdue-subdued font-medium text-overdue',
  soft: 'border border-overdue/40 bg-canvas text-overdue',
  muted: 'border border-transparent text-ink-mute',
};

export interface ToneBadgeProps {
  tone: ChipTone;
  children: ReactNode;
  title?: string;
}

/** Etiqueta compacta com o tom da situação. */
export function ToneBadge({ tone, children, title }: ToneBadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-caption whitespace-nowrap',
        TONE_CLASSES[tone]
      )}
    >
      {children}
    </span>
  );
}
