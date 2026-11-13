import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

import type { RuleTone } from '../utils/compliance';

/**
 * Violação usa terracota (`overdue`), nunca vermelho: o vermelho é só erro e exclusão
 * (DESIGN.md). O bloqueante se distingue por borda, peso e pelo texto "bloqueante".
 */
const TONE_CLASSES: Record<RuleTone, string> = {
  neutral: 'border border-hairline bg-canvas text-ink-secondary',
  alert: 'border border-transparent bg-overdue-subdued text-overdue',
  blocking: 'border border-overdue bg-overdue-subdued font-medium text-overdue',
  muted: 'border border-transparent text-ink-mute',
};

export interface ToneBadgeProps {
  tone: RuleTone;
  children: ReactNode;
  title?: string;
  className?: string;
}

/** Etiqueta compacta com o tom da situação de uma regra. */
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
